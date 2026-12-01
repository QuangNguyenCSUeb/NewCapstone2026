const SAMPLE_OUTPUT = `Linux raspberrypi 4.19.93-v7l+ #1290 SMP Fri Jan 10 16:45:11 GMT 2020 armv7l GNU/Linux
1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000
    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00
    inet 127.0.0.1/8 scope host lo
       valid_lft forever preferred_lft forever
    inet6 ::1/128 scope host
       valid_lft forever preferred_lft forever
2: eth0: <NO-CARRIER,BROADCAST,MULTICAST,UP> mtu 1500 qdisc mq state DOWN group default qlen 1000
    link/ether dc:a6:32:1d:a9:57 brd ff:ff:ff:ff:ff:ff
3: wlan0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc pfifo_fast state UP group default qlen 1000
    link/ether dc:a6:32:1d:a9:59 brd ff:ff:ff:ff:ff:ff
    inet 172.20.10.3/28 brd 172.20.10.15 scope global dynamic noprefixroute wlan0
       valid_lft 2859sec preferred_lft 2409sec
    inet6 2600:383:701:ea1a:614c:8d7d:e389:f3bd/64 scope global mngtmpaddr noprefixroute
       valid_lft forever preferred_lft forever
    inet6 fe80::1743:5004:a2e:3350/64 scope link
       valid_lft forever preferred_lft forever
Architecture:        armv7l
Byte Order:          Little Endian
CPU(s):              4
On-line CPU(s) list: 0-3
Thread(s) per core:  1
Core(s) per socket:  4
Socket(s):           1
Vendor ID:           ARM
Model:               3
Model name:          Cortex-A72
Stepping:            r0p3
CPU max MHz:         1500.0000
CPU min MHz:         600.0000
BogoMIPS:            108.00
Flags:               half thumb fastmult vfp edsp neon vfpv3 tls vfpv4 idiva idivt vfpd32 lpae evtstrm crc32
              total        used        free      shared  buff/cache   available
Mem:          3.8Gi       752Mi       2.1Gi       413Mi       1.0Gi       2.6Gi
Swap:          99Mi          0B        99Mi
Filesystem      Size  Used Avail Use% Mounted on
/dev/root        30G  5.6G   23G  21% /
devtmpfs        1.8G     0  1.8G   0% /dev
tmpfs           2.0G   80M  1.9G   5% /dev/shm
tmpfs           2.0G  9.8M  1.9G   1% /run
tmpfs           5.0M  4.0K  5.0M   1% /run/lock
tmpfs           2.0G     0  2.0G   0% /sys/fs/cgroup
/dev/mmcblk0p1  253M   53M  200M  21% /boot
tmpfs           391M  4.0K  391M   1% /run/user/1000
 12:19:34 up  1:49,  3 users,  load average: 0.07, 0.05, 0.01`;

const $ = (selector) => document.querySelector(selector);

async function request(url, options = {}) {
  const response = await fetch(url, options);
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#39;",
    '"': "&quot;"
  }[character]));
}

function formatDate(value) {
  if (!value) return "Unknown time";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

function setConnection(online) {
  const label = $("#connectionText");
  const badge = $("#healthBadge");
  if (label) label.textContent = online ? "API online" : "API unavailable";
  badge?.classList.toggle("offline", !online);
}

function countsFrom(items, counts) {
  const total = counts?.total || items.length || 0;
  const passed = counts?.passed ?? items.filter((item) => Number(item.compliant) === 1).length;
  const failed = counts?.failed ?? Math.max(total - passed, 0);
  return { total, passed, failed, score: total ? Math.round((passed / total) * 100) : 0 };
}

function renderResults(items = []) {
  const body = $("#resultsBody");
  if (!body) return;
  if (!items.length) {
    body.innerHTML = '<tr><td colspan="5" class="empty-cell">No results yet.</td></tr>';
    return;
  }
  body.innerHTML = items.map((item) => {
    const passed = Number(item.compliant) === 1;
    return `<tr>
      <td>${escapeHtml(item.category || "General")}</td>
      <td>${escapeHtml(item.label || "")}</td>
      <td>${escapeHtml(item.value || "Not detected")}</td>
      <td><span class="badge ${passed ? "pass" : "fail"}">${passed ? "Pass" : "Fail"}</span></td>
      <td>${escapeHtml(item.suggestion || (passed ? "No action required." : "Review this control."))}</td>
    </tr>`;
  }).join("");
}

function renderScore(scan, items, counts) {
  const stats = countsFrom(items, counts);
  $("#emptyState")?.classList.add("hidden");
  $("#summaryState")?.classList.remove("hidden");
  if ($("#scoreText")) $("#scoreText").textContent = stats.score >= 80 ? "Mostly compliant" : "Needs attention";
  if ($("#scoreValue")) $("#scoreValue").textContent = `${stats.score}%`;
  if ($("#scoreMeter")) $("#scoreMeter").style.width = `${stats.score}%`;
  if ($("#summaryText")) $("#summaryText").textContent = scan?.ai_summary || "Assessment complete.";
  if ($("#passedCount")) $("#passedCount").textContent = stats.passed;
  if ($("#failedCount")) $("#failedCount").textContent = stats.failed;
  if ($("#totalCount")) $("#totalCount").textContent = stats.total;
  if ($("#lastUpdated")) $("#lastUpdated").textContent = scan?.created_at ? `Assessed ${formatDate(scan.created_at)}` : "";
  renderResults(items);
  drawPassFailChart($("#passFailChart"), stats.passed, stats.failed);
  drawCategoryChart($("#categoryChart"), items);
}

function renderSpecs(scan) {
  const grid = $("#specGrid");
  if (!grid) return;
  const fields = [
    ["Scan ID", scan?.id ? `SCAN-${String(scan.id).padStart(4, "0")}` : "n/a"],
    ["Created", formatDate(scan?.created_at)],
    ["Storage", "SQLite · scans retained"]
  ];
  grid.innerHTML = fields.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join("");
}

async function loadLatest() {
  try {
    const health = await request("/api/health");
    setConnection(health?.status === "online");
    const data = await request("/api/latest");
    if (!data?.scan) {
      $("#reportEmpty")?.classList.remove("hidden");
      $("#reportContent")?.classList.add("hidden");
      return;
    }
    $("#reportEmpty")?.classList.add("hidden");
    $("#reportContent")?.classList.remove("hidden");
    renderScore(data.scan, data.items || [], data.counts);
    renderSpecs(data.scan);
  } catch (error) {
    setConnection(false);
    console.error(error);
  }
}

async function submitScan(event) {
  event.preventDefault();
  const message = $("#formMessage");
  const button = $("#submitBtn");
  message.textContent = "Analyzing with Gemini...";
  button.disabled = true;
  try {
    const data = await request("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw_output: $("#rawOutput").value })
    });
    renderScore({ ai_summary: data.summary, created_at: new Date().toISOString() }, data.items || [], null);
    message.textContent = "Scan saved. Open the dashboard to review charts.";
    $("#rawOutput").value = "";
  } catch (error) {
    message.textContent = error.message || "Could not complete assessment";
  }
  button.disabled = false;
}

async function loadHistory() {
  const body = $("#historyBody");
  if (!body) return;
  try {
    const data = await request("/api/history");
    if (!data?.scans?.length) {
      body.innerHTML = '<tr><td colspan="3" class="empty-cell">No assessments archived yet.</td></tr>';
      return;
    }
    body.innerHTML = data.scans.map((scan) => `<tr>
      <td>SCAN-${String(scan.id).padStart(4, "0")}</td>
      <td>${escapeHtml(formatDate(scan.created_at))}</td>
      <td>${escapeHtml(scan.ai_summary || "No summary available.")}</td>
    </tr>`).join("");
  } catch (error) {
    body.innerHTML = '<tr><td colspan="3" class="empty-cell">Archive unavailable.</td></tr>';
    console.error(error);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  $("#scanForm")?.addEventListener("submit", submitScan);
  const pilogFile = $("#pilogFile");
  pilogFile?.addEventListener("change", () => {
    const message = $("#formMessage");
    if (!pilogFile.value) return;
    pilogFile.disabled = true;
    message.textContent = "Loading pilog file...";
    request(`/api/pilog/file?name=${encodeURIComponent(pilogFile.value)}`)
      .then((data) => {
        $("#rawOutput").value = data.raw_output || "";
        message.textContent = `${data.file} loaded`;
      })
      .catch((error) => {
        message.textContent = error.message || "Could not load pilog file";
      })
      .finally(() => {
        pilogFile.disabled = false;
      });
  });
  if (pilogFile) {
    request("/api/pilog/files")
      .then((data) => {
        data.files.forEach((file) => {
          const option = document.createElement("option");
          option.value = file;
          option.textContent = file;
          pilogFile.append(option);
        });
      })
      .catch((error) => {
        $("#formMessage").textContent = error.message || "Could not list pilog files";
      });
  }
  loadLatest();
  loadHistory();
});
