/**
 * LokSahayAI — Dashboard Charts & Analytics
 * Uses vanilla JS canvas drawing (no external chart library needed)
 */

document.addEventListener('DOMContentLoaded', () => {
  initDashboard();
  updateLiveClock();
  setInterval(updateLiveClock, 1000);
});

// ═══════════════════════════════════════════════════════════════
// FETCH ANALYTICS & RENDER
// ═══════════════════════════════════════════════════════════════
const FALLBACK_DATA = {
  avg_difficulty_score: 62.4,
  assisted_users: 1847,
  completion_rate: 78.3,
  daily_submissions: [42, 58, 73, 61, 89, 95, 110, 87, 102, 118, 134, 129, 145, 158],
  language_dist: { English: 54, Hindi: 31, Tamil: 8, Telugu: 7 },
  assist_triggers: [12, 18, 24, 31, 28, 35, 42, 38, 44, 51, 48, 55, 62, 58]
};

async function initDashboard() {
  let data = FALLBACK_DATA;
  try {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 3000);       // 3s timeout
    const res = await fetch('/api/analytics', { signal: ctrl.signal });
    if (res.ok) data = await res.json();
  } catch { /* use fallback */ }

  // Animate analytics cards
  animateCounter('statDiff', data.avg_difficulty_score, '%', 1);
  animateCounter('statAssist', data.assisted_users, '', 0);
  animateCounter('statCompletion', data.completion_rate, '%', 1);
  animateCounter('statDropoff', 100 - data.completion_rate, '%', 1);

  // Draw charts
  drawBarChart('submissionsChart', data.daily_submissions);
  drawAssistChart('assistChart', data.assist_triggers);
  drawDonutChart('langChart', data.language_dist);
}

// ═══════════════════════════════════════════════════════════════
// ANIMATED COUNTER
// ═══════════════════════════════════════════════════════════════
function animateCounter(id, target, suffix, decimals) {
  const el = document.getElementById(id);
  if (!el) return;
  const duration = 1500;
  const start = performance.now();
  function step(now) {
    const progress = Math.min((now - start) / duration, 1);
    const ease = 1 - Math.pow(1 - progress, 3); // ease-out cubic
    const current = (target * ease).toFixed(decimals);
    el.textContent = current + suffix;
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

// ═══════════════════════════════════════════════════════════════
// BAR CHART — Daily Submissions
// ═══════════════════════════════════════════════════════════════
function drawBarChart(canvasId, data) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width  = canvas.offsetWidth;
  const H = canvas.height = 200;

  const padding = { top: 20, bottom: 30, left: 40, right: 10 };
  const chartW = W - padding.left - padding.right;
  const chartH = H - padding.top - padding.bottom;
  const max = Math.max(...data);
  const barW = (chartW / data.length) * 0.65;
  const gap  = (chartW / data.length) * 0.35;

  // Gradient
  const grad = ctx.createLinearGradient(0, padding.top, 0, H - padding.bottom);
  grad.addColorStop(0, 'rgba(0,174,239,0.9)');
  grad.addColorStop(1, 'rgba(0,119,182,0.4)');

  const days = ['M','T','W','T','F','S','S','M','T','W','T','F','S','S'];

  // Animate bars
  let animFrame = 0;
  const totalFrames = 50;

  function drawFrame() {
    ctx.clearRect(0, 0, W, H);
    const progress = Math.min(animFrame / totalFrames, 1);
    const ease = 1 - Math.pow(1 - progress, 3);

    // Y-axis gridlines
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padding.top + (chartH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(W - padding.right, y);
      ctx.stroke();
      // Y labels
      ctx.fillStyle = 'rgba(120,140,168,0.7)';
      ctx.font = '10px DM Sans, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(Math.round(max * (1 - i / 4)), padding.left - 5, y + 4);
    }

    data.forEach((val, i) => {
      const x = padding.left + i * (barW + gap) + gap / 2;
      const barH_full = (val / max) * chartH;
      const barH_now  = barH_full * ease;
      const y = H - padding.bottom - barH_now;

      // Bar
      ctx.fillStyle = grad;
      roundRect(ctx, x, y, barW, barH_now, 5);
      ctx.fill();

      // Value label on top
      if (progress > 0.85) {
        ctx.fillStyle = 'rgba(0,212,255,0.9)';
        ctx.font = 'bold 9px DM Sans, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(val, x + barW / 2, y - 4);
      }

      // X label
      ctx.fillStyle = 'rgba(120,140,168,0.7)';
      ctx.font = '10px DM Sans, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(days[i] || '', x + barW / 2, H - 8);
    });

    animFrame++;
    if (animFrame <= totalFrames) requestAnimationFrame(drawFrame);
  }
  requestAnimationFrame(drawFrame);
}

// ═══════════════════════════════════════════════════════════════
// LINE CHART — Assist Triggers
// ═══════════════════════════════════════════════════════════════
function drawAssistChart(canvasId, data) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width  = canvas.offsetWidth;
  const H = canvas.height = 200;

  const padding = { top: 20, bottom: 30, left: 35, right: 15 };
  const chartW = W - padding.left - padding.right;
  const chartH = H - padding.top - padding.bottom;
  const max = Math.max(...data);

  const points = data.map((val, i) => ({
    x: padding.left + (i / (data.length - 1)) * chartW,
    y: H - padding.bottom - (val / max) * chartH,
  }));

  // Gradient fill under line
  const fillGrad = ctx.createLinearGradient(0, padding.top, 0, H);
  fillGrad.addColorStop(0, 'rgba(0,229,160,0.25)');
  fillGrad.addColorStop(1, 'rgba(0,229,160,0)');

  let animFrame = 0;
  const totalFrames = 60;

  function drawFrame() {
    ctx.clearRect(0, 0, W, H);
    const progress = Math.min(animFrame / totalFrames, 1);
    const ease = 1 - Math.pow(1 - progress, 3);

    const visCount = Math.ceil(points.length * ease);

    // Gridlines
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padding.top + (chartH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(W - padding.right, y);
      ctx.stroke();
    }

    if (visCount < 2) { animFrame++; requestAnimationFrame(drawFrame); return; }

    // Fill path
    ctx.beginPath();
    ctx.moveTo(points[0].x, H - padding.bottom);
    points.slice(0, visCount).forEach(p => ctx.lineTo(p.x, p.y));
    ctx.lineTo(points[visCount - 1].x, H - padding.bottom);
    ctx.closePath();
    ctx.fillStyle = fillGrad;
    ctx.fill();

    // Line
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    points.slice(1, visCount).forEach(p => ctx.lineTo(p.x, p.y));
    ctx.strokeStyle = '#00E5A0';
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Dots
    points.slice(0, visCount).forEach((p, i) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#00E5A0';
      ctx.fill();
      ctx.strokeStyle = 'var(--bg2, #0F1620)';
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    animFrame++;
    if (animFrame <= totalFrames) requestAnimationFrame(drawFrame);
  }
  requestAnimationFrame(drawFrame);
}

// ═══════════════════════════════════════════════════════════════
// DONUT CHART — Language Distribution
// ═══════════════════════════════════════════════════════════════
function drawDonutChart(canvasId, data) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const size = Math.min(canvas.offsetWidth, 160);
  canvas.width = canvas.height = size;
  const cx = size / 2, cy = size / 2;
  const R = size * 0.42, r = size * 0.26;

  const colors = ['#00AEEF', '#00E5A0', '#FFB627', '#FF4D6D'];
  const entries = Object.entries(data);
  const total = entries.reduce((s, [, v]) => s + v, 0);

  let startAngle = -Math.PI / 2;
  let animFrame = 0;
  const totalFrames = 50;

  function drawFrame() {
    ctx.clearRect(0, 0, size, size);
    const progress = Math.min(animFrame / totalFrames, 1);
    const ease = 1 - Math.pow(1 - progress, 3);
    let angle = startAngle;

    entries.forEach(([, val], i) => {
      const slice = (val / total) * Math.PI * 2 * ease;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, angle, angle + slice);
      ctx.closePath();
      ctx.fillStyle = colors[i % colors.length];
      ctx.fill();

      // Gap between slices
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, R, angle, angle + slice);
      ctx.closePath();
      ctx.strokeStyle = '#0F1620';
      ctx.lineWidth = 2;
      ctx.stroke();

      angle += slice;
    });

    // Inner circle (donut hole)
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#0F1620';
    ctx.fill();

    // Center text
    if (progress > 0.8) {
      ctx.fillStyle = '#00AEEF';
      ctx.font = `bold ${size * 0.18}px Syne, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(total + '%', cx, cy - 6);
      ctx.fillStyle = 'rgba(120,140,168,0.8)';
      ctx.font = `${size * 0.09}px DM Sans, sans-serif`;
      ctx.fillText('users', cx, cy + 12);
    }

    animFrame++;
    if (animFrame <= totalFrames) requestAnimationFrame(drawFrame);
  }
  requestAnimationFrame(drawFrame);

  // Build legend
  const legendEl = document.getElementById('langLegend');
  if (!legendEl) return;
  legendEl.innerHTML = entries.map(([lang, val], i) => `
    <div class="legend-item">
      <div class="legend-dot" style="background:${colors[i % colors.length]}"></div>
      <span class="legend-label">${lang}</span>
      <span class="legend-val">${val}%</span>
    </div>
  `).join('');
}

// ═══════════════════════════════════════════════════════════════
// HELPER — Rounded Rectangle
// ═══════════════════════════════════════════════════════════════
function roundRect(ctx, x, y, w, h, r) {
  if (h < r) r = h;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

// ═══════════════════════════════════════════════════════════════
// LIVE CLOCK
// ═══════════════════════════════════════════════════════════════
function updateLiveClock() {
  const el = document.getElementById('liveClock');
  if (!el) return;
  const now = new Date();
  el.textContent = now.toLocaleString('en-IN', {
    weekday: 'short', year: 'numeric', month: 'short',
    day: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

// Debounced resize — only triggers if dashboard canvases exist
let resizeTimer;
window.addEventListener('resize', () => {
  if (!document.getElementById('submissionsChart')) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(initDashboard, 400);
});
