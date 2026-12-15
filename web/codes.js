/* Checks hunt answers and Otto's Log codes on this device. Nothing typed is sent or saved.
   Answers are kept only as SHA-256 hashes, so they can't be read straight out of the file.
   check(code, rungsOpened) gives { kind: "hunt", chapter } | { kind: "book", rung } |
   { kind: "book_locked", first } | { kind: "none" }. */
(() => {
  "use strict";
  // each answer opens the next chapter; 6 is the finale
  const HUNT = {
    "536933e11fb6042ed22493e3d642cf347a206939fcbefb75ee81b0e3e7129560": 1,
    "ad4a2cef442e967a67b7431f5af659830dc5bd451dd68e7017ac19d956254a71": 2,
    "87bb1701ee74015d2546ef91a664e520950e78581ed6e48ff98770f95a1d2854": 3,
    "8805cdea2b197df5fd555dc359a7f5beed2e6d65de498ce3df3de94d78e1e262": 4,
    "6ea2fdb3399f4d2e806beb01e9a3371bd622bed6a409acf3151818d738c370ec": 5,
    "33d29b48aa0970167da1f1044872bbbdb1fbf4a6a2a7a94cbb157cdcc9e231b1": 5,
    "158697f04f7faaffeb526ff18451d6cb9fccfc494812fc260873aaa4102eaaea": 6
  };
  // Otto's Log codes open in order, starting with OTTO
  const BOOK = {
    "4991c47202960c5755d6886af261b0d8f6ccc929551d867a6f557a9353d4f1c5": 1,
    "0081779c287d567d9ca622f4c0cc2ede819b0cc7f286a5f01d8c3c0178191ad6": 2,
    "29a1af58c138274076260b2d9c83b8378cc951a68d9b4de13794b853d695e431": 3,
    "83cf8b609de60036a8277bd0e96135751bbc07eb234256d4b65b893360651bf2": 4,
    "48695422fbc25ad01b6371edbb9f7e8006522384ba4282787e385f3fbc8e5302": 5,
    "b1a36d25d9633ed2ac04939fcb614ccb2b513243c148f18694592ae037f9d35f": 6,
    "2779c69269ad37bd3eef52616c8a28b41e47cf0c937c2dd888a89e7c12cec842": 7,
    "b24d6d33736ecd5604a4b17bc9c6481039fac362bb7df044ef1c10a2bfd21db6": 8,
    "a45c61102367dc58966d225aaced91f7566d8d293e3debb2be89014f98dcfb90": 9
  };
  const norm = (c) => String(c || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  async function sha256(s){
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  async function check(code, rungs = 0){
    const d = await sha256(norm(code));
    if (BOOK[d]) return BOOK[d] > rungs + 1 ? { kind: "book_locked", first: rungs === 0 } : { kind: "book", rung: BOOK[d] };
    if (HUNT[d]) return { kind: "hunt", chapter: HUNT[d] };
    return { kind: "none" };
  }
  window.OttoCodes = { check };
  // the link that goes out when a player shares (the Play Store page)
  window.OTTO_SHARE_URL = "https://play.google.com/store/apps/details?id=com.ottopuzzlehunt.app";
})();
