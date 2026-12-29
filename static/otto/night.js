/* Otto's Night Shift (/otto/night): sleep sounds (static/sleep.js), their timer, and the countdown. All on the phone. */
(function () {
  "use strict";
  const SL = window.RoboSleep, $ = (id) => document.getElementById(id);
  $("grid").innerHTML = Object.entries(SL.sounds).map(([id, s]) => `<button class="tile" type="button" data-s="${id}"><i aria-hidden="true">${s.icon}</i>${s.name}</button>`).join("");
  let volKey = null;
  function ui() {
    const on = SL.mix.filter((id) => SL.isOn(id)), left = SL.endsAt ? Math.max(0, SL.endsAt - Date.now()) : 0;
    const clock = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}`;
    $("now").textContent = SL.playing ? `Playing: ${on.map((id) => SL.sounds[id].name).join(" + ")}${SL.endsAt ? "" : " · no timer"}` : "Nothing playing yet.";
    $("left").textContent = SL.playing ? (SL.endsAt ? clock : "∞") : "Sweet dreams";
    $("stop").hidden = !SL.playing;
    document.querySelectorAll("[data-s]").forEach((b) => b.setAttribute("aria-pressed", String(SL.isOn(b.dataset.s))));
    document.querySelectorAll("[data-t]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.t === SL.timer)));
    if (volKey !== on.join()) {
      volKey = on.join();
      $("vols").innerHTML = on.map((id) => `<label><span aria-hidden="true">${SL.sounds[id].icon}</span><input type="range" min="0" max="100" value="${Math.round(SL.vol(id) * 100)}" data-v="${id}" aria-label="${SL.sounds[id].name} volume"></label>`).join("");
    }
  }
  SL.onchange = ui;
  $("grid").addEventListener("click", (e) => { const id = e.target.closest("[data-s]")?.dataset.s; if (id) SL.toggle(id); });
  $("vols").addEventListener("input", (e) => SL.setVol(e.target.dataset.v, e.target.value / 100));
  $("timer").addEventListener("click", (e) => { const b = e.target.closest("[data-t]"); if (b) SL.setTimer(+b.dataset.t); });
  $("stop").addEventListener("click", () => SL.stopAll());
  $("out").addEventListener("click", () => { if (!SL.playing) SL.start(); $("dark").hidden = false; ui(); $("back").focus(); });
  $("back").addEventListener("click", () => { $("dark").hidden = true; $("out").focus(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") $("dark").hidden = true; });
  ui();

  const KEY = "robodad.countdown";
  function cd() {
    let c = null; try { c = JSON.parse(localStorage.getItem(KEY) || "null"); } catch {}
    $("cdShow").hidden = !c; $("cdForm").hidden = !!c;
    if (!c) return;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const [y, m, d] = c.date.split("-").map(Number), days = Math.round((new Date(y, m - 1, d) - today) / 86400000);
    $("days").textContent = days > 0 ? `${days} day${days === 1 ? "" : "s"}` : days === 0 ? "Today!" : `${-days} day${days === -1 ? "" : "s"} ago`;
    $("cdText").textContent = days > 0 ? `until ${c.name}` : days === 0 ? `${c.name} is today. You've got this.` : `since ${c.name}. How did it go?`;
  }
  $("cdForm").addEventListener("submit", (e) => { e.preventDefault(); try { localStorage.setItem(KEY, JSON.stringify({ name: $("cdName").value.trim().slice(0, 30), date: $("cdDate").value })); } catch {} cd(); });
  $("cdClear").addEventListener("click", () => { try { localStorage.removeItem(KEY); } catch {} $("cdForm").reset(); cd(); });
  cd();
})();
