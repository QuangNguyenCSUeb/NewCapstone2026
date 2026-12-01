function drawPassFailChart(canvas, passed, failed) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const total = passed + failed;
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);

  const cx = width / 2;
  const cy = height / 2 - 8;
  const radius = Math.min(width, height) / 2.8;
  const start = -Math.PI / 2;
  const passAngle = total ? (passed / total) * Math.PI * 2 : 0;

  ctx.lineWidth = 28;
  ctx.lineCap = "butt";

  ctx.beginPath();
  ctx.strokeStyle = "#e5ecf3";
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  if (total) {
    ctx.beginPath();
    ctx.strokeStyle = "#1b8a5a";
    ctx.arc(cx, cy, radius, start, start + passAngle);
    ctx.stroke();

    ctx.beginPath();
    ctx.strokeStyle = "#c43c3c";
    ctx.arc(cx, cy, radius, start + passAngle, start + Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = "#102033";
  ctx.font = "700 22px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(total ? `${Math.round((passed / total) * 100)}%` : "0%", cx, cy + 6);

  ctx.font = "12px Segoe UI, sans-serif";
  ctx.fillStyle = "#1b8a5a";
  ctx.fillText(`Pass ${passed}`, cx - 50, height - 12);
  ctx.fillStyle = "#c43c3c";
  ctx.fillText(`Fail ${failed}`, cx + 50, height - 12);
}

function drawCategoryChart(canvas, items) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const groups = {};
  items.forEach((item) => {
    const key = item.category || "Other";
    if (!groups[key]) groups[key] = { passed: 0, failed: 0 };
    if (item.compliant) groups[key].passed += 1;
    else groups[key].failed += 1;
  });

  const labels = Object.keys(groups);
  if (!labels.length) {
    ctx.fillStyle = "#5b6b7c";
    ctx.fillText("No category data", 16, 24);
    return;
  }

  const max = Math.max(...labels.map((label) => groups[label].passed + groups[label].failed), 1);
  const chartLeft = 70;
  const chartRight = canvas.width - 16;
  const chartTop = 16;
  const chartBottom = canvas.height - 28;
  const barHeight = Math.min(28, (chartBottom - chartTop) / labels.length - 10);

  labels.forEach((label, index) => {
    const y = chartTop + index * ((chartBottom - chartTop) / labels.length);
    const total = groups[label].passed + groups[label].failed;
    const passWidth = ((groups[label].passed / max) * (chartRight - chartLeft));
    const failWidth = ((groups[label].failed / max) * (chartRight - chartLeft));

    ctx.fillStyle = "#5b6b7c";
    ctx.font = "12px Segoe UI, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(label, chartLeft - 8, y + 16);

    ctx.fillStyle = "#1b8a5a";
    ctx.fillRect(chartLeft, y, passWidth, barHeight);
    ctx.fillStyle = "#c43c3c";
    ctx.fillRect(chartLeft + passWidth, y, failWidth, barHeight);
    ctx.fillStyle = "#102033";
    ctx.textAlign = "left";
    ctx.fillText(String(total), chartLeft + passWidth + failWidth + 6, y + 16);
  });
}
