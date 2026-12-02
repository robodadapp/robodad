/* The Lost Cartridge: O.T.T.O's puzzle hunt, narrated by Otto, who Dev left the cartridge with. Hand-written chapters and hints.
   The prize is the game on the cartridge. Its name never appears whole until the last answer is typed.
   Each chapter's first hint is a Word clue that pays off words from Vocabulary with Dad.
   Answers are checked on the server (and only stored there as hashes). */
window.HUNT = {
  title: "The Lost Cartridge",
  chapters: {
    1: {
      name: "Scrambled Memory", kicker: "Chapter 1 of 5", who: "Professor Dad's chalkboard",
      story: "Otto here. Power surge, and my memory's scrambled. Dev left one cartridge in my care and split its password into five pieces so it couldn't be found too early. Now I can't remember a single one. First piece is a maths problem. Of course it is.",
      puzzle: `<div class="hunt-board"><p>Solve for <i>x</i>. Then turn each answer into a letter: A&nbsp;=&nbsp;1, B&nbsp;=&nbsp;2, C&nbsp;=&nbsp;3…</p>
        <ol><li>3x − 5 = 25</li><li>2x + 1 = 31</li><li>x ÷ 5 = 5</li><li>x² = 256 <small>(x is positive)</small></li><li>7x = 7</li><li>5x − 3 = 17</li></ol></div>
        <div class="hunt-tray" aria-hidden="true"><i></i><i class="chalk"></i><i class="eraser"></i></div>
        <details class="hunt-decoder"><summary>Dad's letter decoder</summary><p class="small">Tap a number to flip it into its letter.</p><div class="hunt-dec">${Array.from({ length: 26 }, (_, k) => `<button type="button" data-n="${k + 1}" aria-label="${k + 1}">${k + 1}</button>`).join("")}</div></details>`,
      hints: ["Word clue: the answer is a compound word. The first half is a synonym for elation; the second is something you press with your thumbs. Dad calls it vintage. You might call it obsolete.", "Solve each one for x, then count along the alphabet.", "The first answer is 10, which is J."],
      solved: "JOYPAD. A strip of the label came back with it: “…for K.” His handwriting. I'd know it in the dark. I mostly am in the dark.",
    },
    2: {
      name: "Up the Stairs", kicker: "Chapter 2 of 5", who: "Dev's note, in French",
      story: "The second piece. Dev wrote it in French so his brother couldn't read it. Smart. Too smart, apparently.",
      puzzle: `<div class="hunt-note hunt-letter"><p lang="fr">« J'ai caché le deuxième morceau tout en haut de la maison, sous le toit, là où on range les vieilles boîtes et les décorations de Noël. Comment s'appelle cette pièce en anglais ? »</p>
        <details><summary>Prefer Spanish?</summary><p lang="es">«Escondí la segunda pieza en lo más alto de la casa, debajo del techo, donde guardamos las cajas viejas y los adornos de Navidad. ¿Cómo se llama ese cuarto en inglés?»</p></details></div>`,
      hints: ["Word clue: this room takes its name from Attica in ancient Greece, where buildings had a decorated top storey. Dad stores his nostalgia up there.", "“Le grenier” in French, “el desván” in Spanish. Now say it in English.", "Five letters, starts with A."],
      solved: "The attic! And another strip of label: 12·21. Same both ways. He did that on purpose. He did everything on purpose.",
    },
    3: {
      name: "The Melody", kicker: "Chapter 3 of 5", who: "A strange signal on the radio",
      story: "Something's coming through on the radio. Five notes, over and over. I think Dev left a message in music.",
      puzzle: `<div class="hunt-keys" data-melody="B A D G E"><button class="primary hunt-play" type="button">▶ Play the signal</button>
        <div class="keys" aria-label="Piano keys">${["C", "D", "E", "F", "G", "A", "B"].map(n => `<span class="key" data-note="${n}"><b>${n}</b></span>`).join("")}</div>
        <p class="small">No sound? Just watch which keys light up.</p></div>`,
      hints: ["Word clue: the five notes spell a noun. It's an emblem you earn, a token of achievement.", "Musical notes are named with the letters A to G.", "Write down the five keys in order. It's something you collect in RoboDad."],
      solved: "BADGE! And a corner of a yellow sticky note. Yellow sticky notes. He used them for promises.",
    },
    4: {
      name: "Dad's Attic", kicker: "Chapter 4 of 5", who: "robodad.app/attic",
      story: "Last thing I remember: Dev climbing up to the attic with a box. Go have a look around. Mind the dust.",
      puzzle: `<p><a class="primary hunt-link" href="/attic">Climb up to the attic →</a></p>
        <p class="small">Found the password up there? Type it into the answer box below, just like the others.</p>`,
      hints: ["Word clue: “salary” may trace back to sal, the Latin for salt. Dad wants his first one, after deductions. Scrutinize the paystub.", "Take-home pay is gross pay minus every deduction.", "The three deductions add up to $88."],
      solved: "392. Dev's first paycheque. He bought a cassette player and a bag of chips. No regrets, he said. Oh, and a second sticky-note corner. This one's blue. Not his colour. Whose is it?",
    },
    5: {
      name: "The Label", kicker: "Chapter 5 of 5", who: "@ottopuzzlehunt's latest post",
      story: "Found the box! The label's torn, the first half missing. I posted a photo of it. The last piece is hiding in plain sight. Classic Dev.",
      puzzle: `<figure class="hunt-post"><div class="hp-img"><span>█████LAND</span><small>for K. · 12·21</small></div>
        <figcaption><b>ottopuzzlehunt</b> Found this in a box in the attic. Half the label's torn off. Still works? 👀<br>
        <span class="tags">#Later #Arcade #Tapes #Eighties #Rewind #Lost #Attic #Nostalgia #DadLife</span></figcaption></figure>`,
      hints: ["Word clue: an acrostic hides a message in the first letters of lines or words. Robo-Grandpa would spot it in a second.", "Look at the first letter of each hashtag.", "Nine letters. Two words joined. Half of it is the thing he always said."],
      solved: "",
    },
  },
  finale: {
    title: "LATERLAND",
    line: "That's it. That's the one he never let me say out loud. The cartridge is yours now, Player Two.",
    note: "P.S. Found this stuck to the box: “An old time capsule in the garage, with a lock on it. Something tells me we'll need it in the new year…”",
  },
};
