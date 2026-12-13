package systemproxy

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

const (
	internetOptionRefresh              = 37
	internetOptionSettingsChanged      = 39
	internetOptionPerConnection        = 75
	internetOptionProxySettingsChanged = 95

	perConnectionFlags       = 1
	perConnectionProxyServer = 2
	perConnectionFlagsUI     = 10

	watchdogArgument = "--archscope-system-proxy-watchdog"
)

var (
	wininet             = windows.NewLazySystemDLL("wininet.dll")
	internetQueryOption = wininet.NewProc("InternetQueryOptionW")
	internetSetOption   = wininet.NewProc("InternetSetOptionW")
	globalFree          = windows.NewLazySystemDLL("kernel32.dll").NewProc("GlobalFree")
)

type system struct{}

type option struct {
	kind uint32
	// The native union holds a DWORD, pointer or eight-byte FILETIME.
	value [8 / unsafe.Sizeof(uintptr(0))]uintptr
}

type optionList struct {
	size        uint32
	connection  *uint16
	count       uint32
	optionError uint32
	options     *option
}

func (system) read() (settings, error) {
	options := []option{{kind: perConnectionFlagsUI}, {kind: perConnectionProxyServer}}
	if err := query(options); err != nil {
		options[0].kind = perConnectionFlags
		if err := query(options); err != nil {
			return settings{}, err
		}
	}
	server := *(**uint16)(unsafe.Pointer(&options[1].value[0]))
	value := ""
	if server != nil {
		value = windows.UTF16PtrToString(server)
		globalFree.Call(uintptr(unsafe.Pointer(server)))
	}
	return settings{Flags: uint32(options[0].value[0]), Server: value}, nil
}

func query(options []option) error {
	list := optionList{count: uint32(len(options)), options: &options[0]}
	list.size = uint32(unsafe.Sizeof(list))
	size := list.size
	ok, _, err := internetQueryOption.Call(0, internetOptionPerConnection, uintptr(unsafe.Pointer(&list)), uintptr(unsafe.Pointer(&size)))
	runtime.KeepAlive(options)
	if ok == 0 {
		if server := options[1].value[0]; server != 0 {
			globalFree.Call(server)
			options[1].value[0] = 0
		}
		return fmt.Errorf("read Windows user proxy settings (option %d): %w", list.optionError, err)
	}
	return nil
}

func (system) write(next settings) error {
	server, err := windows.UTF16PtrFromString(next.Server)
	if err != nil {
		return err
	}
	options := []option{{kind: perConnectionProxyServer}, {kind: perConnectionFlags}}
	options[0].value[0] = uintptr(unsafe.Pointer(server))
	options[1].value[0] = uintptr(next.Flags)
	list := optionList{count: uint32(len(options)), options: &options[0]}
	list.size = uint32(unsafe.Sizeof(list))
	ok, _, err := internetSetOption.Call(0, internetOptionPerConnection, uintptr(unsafe.Pointer(&list)), uintptr(list.size))
	runtime.KeepAlive(options)
	runtime.KeepAlive(server)
	if ok == 0 {
		return fmt.Errorf("write Windows user proxy settings (option %d): %w", list.optionError, err)
	}
	return nil
}

func (system) notify() {
	internetSetOption.Call(0, internetOptionProxySettingsChanged, 0, 0)
	internetSetOption.Call(0, internetOptionSettingsChanged, 0, 0)
	internetSetOption.Call(0, internetOptionRefresh, 0, 0)
}

func requirePerUser() error {
	key, err := registry.OpenKey(registry.LOCAL_MACHINE, `Software\Policies\Microsoft\Windows\CurrentVersion\Internet Settings`, registry.QUERY_VALUE|registry.WOW64_64KEY)
	if errors.Is(err, registry.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	defer key.Close()
	value, _, err := key.GetIntegerValue("ProxySettingsPerUser")
	if errors.Is(err, registry.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if value == 0 {
		return errors.New("automatic proxy is unavailable with machine-wide Windows proxy settings")
	}
	return nil
}

func proxyPaths() (string, string, error) {
	local, err := os.UserCacheDir()
	if err != nil {
		return "", "", err
	}
	root := filepath.Join(local, "ArchScope", "captures")
	return filepath.Join(root, "system-proxy.json"), filepath.Join(root, "system-proxy.lock"), nil
}

func lock(path string, wait bool) (*os.File, error) {
	file, err := os.OpenFile(path, os.O_CREATE|os.O_RDWR, 0600)
	if err != nil {
		return nil, err
	}
	flags := uint32(windows.LOCKFILE_EXCLUSIVE_LOCK)
	if !wait {
		flags |= windows.LOCKFILE_FAIL_IMMEDIATELY
	}
	if err := windows.LockFileEx(windows.Handle(file.Fd()), flags, 0, 1, 0, &windows.Overlapped{}); err != nil {
		file.Close()
		return nil, err
	}
	return file, nil
}

func Start(address string) (func() error, error) {
	if err := requirePerUser(); err != nil {
		return nil, err
	}
	path, lockPath, err := proxyPaths()
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(filepath.Dir(path), 0700); err != nil {
		return nil, err
	}
	guard, err := lock(lockPath, false)
	if errors.Is(err, windows.ERROR_LOCK_VIOLATION) {
		return nil, errors.New("another ArchScope instance is using the Windows system proxy")
	}
	if err != nil {
		return nil, err
	}
	keepGuard := false
	defer func() {
		if !keepGuard {
			guard.Close()
		}
	}()
	system := system{}
	if err := restore(path, "", system); err != nil {
		return nil, err
	}
	current, err := system.read()
	if err != nil {
		return nil, err
	}
	var random [16]byte
	if _, err := rand.Read(random[:]); err != nil {
		return nil, err
	}
	token := hex.EncodeToString(random[:])
	saved, err := newJournal(token, address, current)
	if err != nil {
		return nil, err
	}
	executable, err := os.Executable()
	if err != nil {
		return nil, err
	}
	watcher := exec.Command(executable, watchdogArgument, token)
	watcher.SysProcAttr = &windows.SysProcAttr{HideWindow: true, CreationFlags: windows.CREATE_NO_WINDOW}
	// Pass a real pipe handle as stdin. Using StdinPipe would give os/exec a
	// parent-owned handle that Wait can close as part of process cleanup.
	readPipe, writePipe, err := os.Pipe()
	if err != nil {
		return nil, err
	}
	defer readPipe.Close()
	watcher.Stdin = readPipe
	if err := watcher.Start(); err != nil {
		writePipe.Close()
		return nil, fmt.Errorf("start automatic proxy recovery process: %w", err)
	}
	go func() { _ = watcher.Wait() }()
	stop := func() error {
		restoreErr := requirePerUser()
		if restoreErr == nil {
			restoreErr = restore(path, token, system)
		}
		closeErr := guard.Close()
		_ = writePipe.Close()
		return errors.Join(restoreErr, closeErr)
	}
	if err := saved.publish(path); err != nil {
		_ = writePipe.Close()
		return nil, err
	}
	keepGuard = true
	if err := system.write(saved.Active); err != nil {
		return nil, errors.Join(err, stop())
	}
	applied, err := system.read()
	if err != nil {
		return nil, errors.Join(err, stop())
	}
	if applied != saved.Active {
		return nil, errors.Join(errors.New("Windows did not apply the automatic proxy settings"), stop())
	}
	system.notify()
	return stop, nil
}

func Recover() error {
	return recoverProxy("", false)
}

func recoverProxy(token string, wait bool) error {
	path, lockPath, err := proxyPaths()
	if err != nil {
		return err
	}
	if _, err := os.Stat(path); errors.Is(err, os.ErrNotExist) {
		return nil
	} else if err != nil {
		return err
	}
	if err := requirePerUser(); err != nil {
		return err
	}
	guard, err := lock(lockPath, wait)
	if !wait && errors.Is(err, windows.ERROR_LOCK_VIOLATION) {
		return nil
	}
	if err != nil {
		return err
	}
	defer guard.Close()
	return restore(path, token, system{})
}

// RunWatchdog is called before the GUI and waits for the owning process's
// pipe to close. It can recover the journal after the process is terminated.
func RunWatchdog(args []string) (bool, error) {
	if len(args) == 0 || args[0] != watchdogArgument {
		return false, nil
	}
	if len(args) != 2 || len(args[1]) != 32 {
		return true, errors.New("invalid automatic proxy recovery token")
	}
	if _, err := hex.DecodeString(args[1]); err != nil {
		return true, err
	}
	if _, err := io.Copy(io.Discard, os.Stdin); err != nil {
		return true, err
	}
	return true, recoverProxy(args[1], true)
}
