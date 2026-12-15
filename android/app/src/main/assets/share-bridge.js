/* A WebView has no share sheet, so navigator.share goes to the phone's own one (MainActivity.Bridge). */
(function () {
  if (window.__ottoShare || !window.OttoNative) return;
  window.__ottoShare = true;
  function toB64(file) {
    return new Promise(function (ok, bad) {
      var fr = new FileReader();
      fr.onload = function () { ok(String(fr.result).split(",")[1] || ""); };
      fr.onerror = bad; fr.readAsDataURL(file);
    });
  }
  function share(d) {
    d = d || {};
    var files = Array.prototype.slice.call(d.files || [], 0, 1);
    return Promise.all(files.map(toB64)).then(function (data) {
      window.OttoNative.share(JSON.stringify({ title: d.title || "", text: d.text || "", url: d.url || "", png: data[0] || "" }));
    });
  }
  Object.defineProperty(navigator, "share", { value: share, configurable: true, writable: true });
  Object.defineProperty(navigator, "canShare", { value: function () { return true; }, configurable: true, writable: true });
})();
