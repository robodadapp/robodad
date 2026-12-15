// O.T.T.O is for ages 13 and up. The question lives on the home screen; every other page loads this
// first and goes home if it hasn't been answered, then comes back. Only the result is saved.
(function () {
  var ok = false;
  try { ok = localStorage.getItem("otto.ageCheck") === "ok"; } catch (e) { ok = false; }
  if (!ok) location.replace("index.html?next=" + encodeURIComponent(location.pathname.split("/").pop()));
})();
