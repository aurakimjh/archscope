(async () => {
  const report = { passed: false, platformFileDropEnabled: false, ignoredOutsideDock: false, cases: [] };
  const folder = "/private/tmp/archscope-jvm-repro/";
  const wait = async (check, description) => {
    const deadline = Date.now() + 10_000;
    while (!check()) {
      if (Date.now() > deadline) throw new Error(`Timed out waiting for ${description}`);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };
  const pane = () => document.querySelector(".tool-pane[data-route]:not([hidden])");
  const button = (label) => [...pane().querySelectorAll("button")].find((item) => item.textContent.trim() === label);
  const dock = () => pane()?.querySelector("[data-file-drop-target]");
  const tab = (label) => [...pane().querySelectorAll('[role="tab"]')].find((item) => item.textContent.trim() === label);
  const route = async (name) => {
    window.dispatchEvent(new CustomEvent("desktop:navigate", { detail: name }));
    await wait(() => pane()?.dataset.route === name && pane().querySelector("main"), name);
  };
  const chooseTab = async (label) => {
    await wait(() => tab(label) && !tab(label).disabled, label);
    tab(label).dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    tab(label).click();
    await wait(() => tab(label)?.dataset.state === "active", `active ${label}`);
  };
  const drop = async (filename) => {
    await wait(dock, "native file dock");
    const box = dock().getBoundingClientRect();
    window._wails.handlePlatformFileDrop([folder + filename], Math.round(box.x + box.width / 2), Math.round(box.y + box.height / 2));
    await wait(() => dock()?.textContent.includes(filename), filename);
  };
  try {
    await wait(() => document.querySelector(".desktop-ribbon"), "desktop ribbon");
    report.platformFileDropEnabled = window._wails.flags.enableFileDrop === true;
    if (!report.platformFileDropEnabled) throw new Error("Native file drop is disabled");
    await route("settings");
    const english = () => [...pane().querySelectorAll(".locale-switch button")].find((item) => item.textContent.trim() === "English");
    await wait(english, "English locale option");
    english().click();
    await wait(() => document.documentElement.lang === "en", "English locale");

    await route("profiler");
    await wait(dock, "profiler dock");
    window._wails.handlePlatformFileDrop([folder + "async-profiler-v2.html"], 5, 5);
    await new Promise((resolve) => setTimeout(resolve, 250));
    report.ignoredOutsideDock = !dock().textContent.includes("async-profiler-v2.html");
    if (!report.ignoredOutsideDock) throw new Error("Drop outside the dock selected a file");
    for (const filename of ["async-profiler-v2.html", "async-profiler-v3.html"]) {
      await drop(filename);
      button("Analyze").click();
      await chooseTab("Summary");
      await wait(() => [...pane().querySelectorAll(".metric-card")].some((card) => card.textContent.includes("Total samples") && card.querySelector("strong")?.textContent === "10"), "10 samples");
      report.cases.push({ filename, samples: 10 });
    }

    await route("thread_dump");
    for (const filename of ["jcmd.log", "jstack.log"]) {
      await wait(() => button("Single dump"), "Single dump mode");
      button("Single dump").click();
      await drop(filename);
      button("Analyze dump").click();
      await chooseTab("Dumps (20)");
      const rows = [...pane().querySelectorAll('[role="tabpanel"][data-state="active"] tbody tr')];
      if (dock() || rows.length !== 20 || rows.some((row, index) => ![...row.cells].some((cell) => cell.textContent === `${filename}#${index + 1}`))) {
        throw new Error(`Unexpected multi-dump result for ${filename}`);
      }
      report.cases.push({ filename, mode: "multi", labeledRows: rows.length });
    }
    report.passed = true;
  } catch (error) {
    report.failure = String(error);
  } finally {
    await fetch(new URL("/wails/runtime", location.href), {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-wails-client-id": window._wails.clientId },
      body: JSON.stringify({ object: 3, method: 0, args: { name: "layout:audit", data: report } }),
    });
  }
})();
