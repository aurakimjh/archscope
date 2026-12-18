import { execFileSync } from 'node:child_process';

// The acceptance sampler requires native process start/parent information from
// Win32_Process. Do not substitute a partial process list or smaller budget.
export function probeWindowsMemorySampler(run = execFileSync) {
  const command = '$ErrorActionPreference="Stop"; $p=Get-CimInstance Win32_Process -Filter "ProcessId=$PID"; if(-not $p -or -not $p.CreationDate){exit 1}; "READY"';
  try {
    const result = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
      encoding: 'utf8', windowsHide: true, timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (String(result).trim() === 'READY') return { ready: true, reason: 'ready' };
  } catch { /* No raw local paths, process information or error output in receipt. */ }
  return { ready: false, reason: 'native_process_snapshot_unavailable' };
}
