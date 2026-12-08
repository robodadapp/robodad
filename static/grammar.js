/* RoboDad Grammar with Dad: two games, content and logic together.
   Comparison Machine: spin silly things into similes and metaphors, then learn what makes an analogy.
   Tense Trouble: one tiny tense change, a totally different meaning, plus the Silly Sentence Time Machine.
   Every question and answer is hand-written and checked, so nothing is made up on the fly.
   index.html opens it with window.GrammarGame.open(container, bridge). */
(function(){
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const esc = (s) => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ======================= Comparison Machine =======================
  const COMPARE_LESSON = [
    ["Simile", "Compares two things using <b>like</b> or <b>as</b>.", "My little brother is as loud as a jet engine."],
    ["Metaphor", "Says one thing <b>is</b> another. No like, no as.", "My little brother is a jet engine."],
    ["Analogy", "<b>Explains</b> how something works by matching it to something familiar, part by part. It can use \"like\", but it goes further than describing.", "A firewall is like a bouncer at a club: it checks everyone and only lets the right ones in."],
  ];
  const SUBJECTS = ["my little brother", "the cafeteria at lunch", "Dad's old car", "Monday morning", "my phone at 2% battery", "the group chat",
    "Grandpa's snoring", "the math test", "my sock drawer", "our dog after a bath", "the school bus", "my brain during exams"];
  const QUALITIES = {
    loud: ["a jet engine", "a rock concert", "a marching band"],
    slow: ["a snail", "a sloth", "dial-up internet"],
    messy: ["a tornado", "a food fight", "a junk drawer"],
    fast: ["a cheetah", "a rocket", "lightning"],
    cold: ["an igloo", "a freezer", "a snowstorm"],
    bright: ["the sun", "a disco ball", "a lighthouse"],
    grumpy: ["a cat in a bathtub", "a bear woken up in January", "a storm cloud"],
    chaotic: ["a zoo", "a circus", "a pinball machine"],
    sleepy: ["a koala", "a hibernating bear", "a cat in a sunbeam"],
    tough: ["a brick wall", "a tank", "a rhino"],
  };
  // kind: s = simile, m = metaphor, a = analogy
  const SPOT = [
    ["My little brother eats like a vacuum cleaner.", "s", "It compares with \"like\"."],
    ["Her voice was as smooth as butter.", "s", "It compares with \"as… as\"."],
    ["The hallway was as quiet as a library on a Sunday.", "s", "\"As quiet as\" is the giveaway."],
    ["My dog snores like a chainsaw.", "s", "It compares with \"like\" and describes one thing: the noise."],
    ["The pizza was as big as a car tire.", "s", "\"As big as\" makes it a simile."],
    ["The ice was as slippery as a waterslide.", "s", "\"As slippery as\" makes it a simile."],
    ["The classroom was a zoo.", "m", "It says the classroom IS a zoo. No like, no as."],
    ["My bedroom is a disaster zone.", "m", "It says the room IS a disaster zone."],
    ["Dad's car is a dinosaur.", "m", "The car isn't really a dinosaur. Saying it IS one makes it a metaphor."],
    ["That test was a monster.", "m", "A test can't be a monster, so it's a metaphor."],
    ["The group chat is a volcano tonight.", "m", "It says the chat IS a volcano, about to erupt."],
    ["My alarm clock is my worst enemy.", "m", "It says the clock IS an enemy. No like or as."],
    ["Time is money.", "m", "It says time IS money. A classic metaphor."],
    ["A firewall is like a bouncer at a club: it checks everyone and only lets the right ones in.", "a", "It uses \"like\", but it explains how a firewall works by matching parts: bouncer = firewall, club = computer."],
    ["Your brain needs sleep the way a phone needs charging: skip it and everything slows down and shuts off early.", "a", "It explains why sleep matters by matching brain to phone and sleep to charging."],
    ["Practising a skill is like saving money: small amounts every day add up to something big.", "a", "It explains how practice works by matching it to saving, step by step."],
    ["The heart works like a pump: it pushes blood through pipes, which are your blood vessels.", "a", "It explains how the heart works: heart = pump, blood vessels = pipes."],
    ["A coach is to a team what a conductor is to an orchestra.", "a", "It matches a relationship: coach leads team the way a conductor leads an orchestra."],
    ["Learning to code is like learning a language: you learn words first, then the rules, then you write your own sentences.", "a", "It explains how coding is learned by matching each stage to learning a language."],
  ];
  const KIND_NAME = { s: "Simile", m: "Metaphor", a: "Analogy" };
  // finish the analogy: A is to B as C is to ?
  // [analogy, right answer, wrong answers, why, link type]. The link type names the relation for Analogy Lanes'
  // "Which link?" gates and its link collection; ANALOGY_LINKS groups types close enough to be confused.
  const FINISH = [
    ["Hot is to cold as up is to ___.", "down", ["over", "high", "top"], "They're opposites.", "Opposites"],
    ["Puppy is to dog as kitten is to ___.", "cat", ["mouse", "pup", "litter"], "Young animal to grown-up animal.", "Baby to grown-up"],
    ["Glove is to hand as sock is to ___.", "foot", ["shoe", "leg", "toe"], "What it covers.", "What it covers"],
    ["Pilot is to plane as captain is to ___.", "ship", ["team", "car", "army"], "Who steers it.", "Who's in charge"],
    ["Chapter is to book as episode is to ___.", "series", ["movie", "remote", "actor"], "A part of the whole.", "Part of a whole"],
    ["Bird is to nest as bee is to ___.", "hive", ["honey", "flower", "sting"], "Where it lives.", "Where it lives"],
    ["Painter is to paint as potter is to ___.", "clay", ["paper", "brush", "glass"], "What they make things from.", "Made from"],
    ["Thermometer is to temperature as ruler is to ___.", "length", ["school", "pencil", "weight"], "What it measures.", "What it measures"],
    ["Caterpillar is to butterfly as tadpole is to ___.", "frog", ["fish", "pond", "toad egg"], "What it grows into.", "Turns into"],
    ["Hungry is to eat as tired is to ___.", "sleep", ["yawn", "bed", "run"], "The feeling, and what fixes it.", "The fix"],
    ["Library is to books as garage is to ___.", "cars", ["houses", "roads", "drivers"], "What's kept there.", "Where it's kept"],
    ["Teacher is to student as coach is to ___.", "athlete", ["referee", "stadium", "whistle"], "Who they help get better.", "Who they help"],
    // opposites
    ["Day is to night as summer is to ___.", "winter", ["spring", "sun", "beach"], "They're opposites: the hottest season and the coldest.", "Opposites"],
    ["Fast is to slow as loud is to ___.", "quiet", ["noisy", "music", "speaker"], "They're opposites.", "Opposites"],
    ["Empty is to full as asleep is to ___.", "awake", ["tired", "bed", "dreaming"], "They're opposites.", "Opposites"],
    ["Win is to lose as push is to ___.", "pull", ["shove", "door", "press"], "They're opposites.", "Opposites"],
    ["Ancient is to modern as rare is to ___.", "common", ["unusual", "gem", "valuable"], "They're opposites: rare means hard to find, common means everywhere.", "Opposites"],
    ["Generous is to selfish as brave is to ___.", "cowardly", ["bold", "heroic", "strong"], "They're opposites.", "Opposites"],
    ["Arrive is to leave as remember is to ___.", "forget", ["recall", "memory", "think"], "They're opposites.", "Opposites"],
    ["Download is to upload as inbox is to ___.", "outbox", ["email", "spam", "phone"], "They're opposites: one comes in, one goes out.", "Opposites"],
    ["Ceiling is to floor as sky is to ___.", "ground", ["cloud", "blue", "bird"], "They're opposites: the top and the bottom.", "Opposites"],
    // baby to grown-up
    ["Calf is to cow as foal is to ___.", "horse", ["goat", "saddle", "barn"], "Young animal to grown-up animal.", "Baby to grown-up"],
    ["Cub is to bear as chick is to ___.", "hen", ["egg", "nest", "feather"], "Young animal to grown-up animal.", "Baby to grown-up"],
    ["Duckling is to duck as gosling is to ___.", "goose", ["swan", "pond", "duck"], "Young animal to grown-up animal. A gosling is a baby goose.", "Baby to grown-up"],
    ["Fawn is to deer as lamb is to ___.", "sheep", ["goat", "wool", "cow"], "Young animal to grown-up animal.", "Baby to grown-up"],
    ["Piglet is to pig as joey is to ___.", "kangaroo", ["lion", "wolf", "emu"], "Young animal to grown-up animal. A joey is a baby kangaroo.", "Baby to grown-up"],
    // turns into
    ["Bud is to flower as acorn is to ___.", "oak", ["squirrel", "leaf", "nut"], "What it grows into.", "Turns into"],
    ["Dough is to bread as batter is to ___.", "cake", ["flour", "oven", "spoon"], "What it turns into once it's baked.", "Turns into"],
    ["Grape is to raisin as plum is to ___.", "prune", ["peach", "cherry", "pit"], "What it turns into once it's dried.", "Turns into"],
    ["Water is to ice as lava is to ___.", "rock", ["steam", "fire", "volcano"], "What it turns into once it cools down.", "Turns into"],
    ["Cocoa is to chocolate as milk is to ___.", "cheese", ["cow", "glass", "cereal"], "What it gets turned into.", "Turns into"],
    // what it covers
    ["Hat is to head as scarf is to ___.", "neck", ["winter", "wool", "hand"], "What it covers.", "What it covers"],
    ["Lid is to pot as cork is to ___.", "bottle", ["tree", "cup", "plate"], "What it covers.", "What it covers"],
    ["Shell is to egg as rind is to ___.", "watermelon", ["grape", "lettuce", "bread"], "The tough outside layer, and what it covers.", "What it covers"],
    ["Screen protector is to phone as helmet is to ___.", "head", ["bike", "football", "knee"], "What it covers to keep safe.", "What it covers"],
    // who's in charge
    ["Driver is to bus as jockey is to ___.", "horse", ["race", "saddle", "track"], "Who steers it.", "Who's in charge"],
    ["Conductor is to orchestra as director is to ___.", "film", ["actor", "ticket", "popcorn"], "Who leads it.", "Who's in charge"],
    ["Captain is to team as principal is to ___.", "school", ["teacher", "desk", "homework"], "Who leads it.", "Who's in charge"],
    ["King is to kingdom as mayor is to ___.", "city", ["crown", "election", "queen"], "Who's in charge of it.", "Who's in charge"],
    // part of a whole
    ["Page is to book as leaf is to ___.", "tree", ["green", "autumn", "rake"], "A part of the whole.", "Part of a whole"],
    ["Finger is to hand as toe is to ___.", "foot", ["shoe", "nail", "sock"], "A part of the whole.", "Part of a whole"],
    ["Wheel is to bike as key is to ___.", "keyboard", ["lock", "door", "house"], "A part of the whole.", "Part of a whole"],
    ["Note is to song as word is to ___.", "sentence", ["letter", "spell", "mouth"], "A part of the whole: notes make a song, words make a sentence.", "Part of a whole"],
    ["Pixel is to screen as brick is to ___.", "wall", ["clay", "red", "builder"], "A part of the whole: lots of tiny ones make the big thing.", "Part of a whole"],
    ["Level is to game as round is to ___.", "match", ["circle", "ball", "score"], "A part of the whole.", "Part of a whole"],
    // group name
    ["Fish is to school as wolf is to ___.", "pack", ["den", "howl", "moon"], "What a group of them is called.", "Group name"],
    ["Bee is to swarm as cow is to ___.", "herd", ["milk", "barn", "calf"], "What a group of them is called.", "Group name"],
    ["Player is to team as singer is to ___.", "choir", ["song", "stage", "microphone"], "The group they belong to.", "Group name"],
    ["Star is to galaxy as soldier is to ___.", "army", ["war", "medal", "uniform"], "The big group they belong to.", "Group name"],
    // where it lives
    ["Horse is to stable as pig is to ___.", "sty", ["mud", "bacon", "oink"], "Where it lives. A pigsty, or sty, is a pig's pen.", "Where it lives"],
    ["Spider is to web as rabbit is to ___.", "burrow", ["carrot", "ears", "hop"], "Where it lives.", "Where it lives"],
    ["Dog is to kennel as bear is to ___.", "den", ["honey", "cub", "picnic"], "Where it lives.", "Where it lives"],
    ["Astronaut is to space station as king is to ___.", "palace", ["crown", "queen", "knight"], "Where they live.", "Where it lives"],
    ["Polar bear is to Arctic as camel is to ___.", "desert", ["hump", "water", "saddle"], "Where it lives.", "Where it lives"],
    // made from
    ["Table is to wood as window is to ___.", "glass", ["curtain", "view", "house"], "What it's made from.", "Made from"],
    ["Sweater is to wool as candle is to ___.", "wax", ["flame", "light", "birthday"], "What it's made from.", "Made from"],
    ["Bread is to flour as cheese is to ___.", "milk", ["mouse", "cracker", "pizza"], "What it's made from.", "Made from"],
    ["Paper is to wood as glass is to ___.", "sand", ["window", "cup", "water"], "What it's made from. Glass is melted sand.", "Made from"],
    ["Jam is to fruit as ketchup is to ___.", "tomatoes", ["fries", "bottle", "mustard"], "What it's made from.", "Made from"],
    ["Jeans is to denim as tire is to ___.", "rubber", ["wheel", "road", "air"], "What it's made from.", "Made from"],
    // what it measures
    ["Clock is to time as scale is to ___.", "weight", ["fish", "kitchen", "numbers"], "What it measures.", "What it measures"],
    ["Speedometer is to speed as compass is to ___.", "direction", ["map", "hike", "circle"], "What it shows you.", "What it measures"],
    ["Measuring cup is to volume as stopwatch is to ___.", "time", ["race", "button", "runner"], "What it measures.", "What it measures"],
    ["Battery bar is to charge as fuel gauge is to ___.", "gas", ["car", "engine", "driver"], "What it measures.", "What it measures"],
    // the fix
    ["Thirsty is to drink as dirty is to ___.", "wash", ["mud", "messy", "puddle"], "The problem, and what fixes it.", "The fix"],
    ["Sleepy is to nap as sweaty is to ___.", "shower", ["run", "gym", "sun"], "The problem, and what fixes it.", "The fix"],
    ["Cold is to jacket as dark is to ___.", "flashlight", ["night", "shadow", "moon"], "The problem, and what fixes it.", "The fix"],
    ["Lost is to map as bored is to ___.", "game", ["couch", "yawn", "homework"], "The problem, and what fixes it.", "The fix"],
    // where it's kept
    ["Wallet is to money as quiver is to ___.", "arrows", ["bow", "shake", "target"], "What's kept there. A quiver is an archer's arrow holder.", "Where it's kept"],
    ["Fridge is to food as closet is to ___.", "clothes", ["door", "bedroom", "monster"], "What's kept there.", "Where it's kept"],
    ["Museum is to art as zoo is to ___.", "animals", ["tickets", "cages", "visitors"], "What's kept there to be seen.", "Where it's kept"],
    ["Cloud is to files as piggy bank is to ___.", "coins", ["pig", "shelf", "hammer"], "What's kept there.", "Where it's kept"],
    // who they help
    ["Doctor is to patient as lawyer is to ___.", "client", ["judge", "court", "case"], "Who they help.", "Who they help"],
    ["Waiter is to diner as tour guide is to ___.", "tourist", ["bus", "map", "museum"], "Who they help.", "Who they help"],
    ["Lifeguard is to swimmers as crossing guard is to ___.", "kids", ["cars", "stop sign", "vest"], "Who they keep safe.", "Who they help"],
    // tool for the job
    ["Chef is to knife as carpenter is to ___.", "saw", ["wood", "chair", "tree"], "The tool they use.", "Tool for the job"],
    ["Writer is to pen as painter is to ___.", "brush", ["picture", "artist", "museum"], "The tool they use.", "Tool for the job"],
    ["Barber is to scissors as gardener is to ___.", "rake", ["flowers", "garden", "soil"], "The tool they use.", "Tool for the job"],
    ["Gamer is to controller as DJ is to ___.", "turntable", ["party", "song", "dance floor"], "The tool they use.", "Tool for the job"],
    // what it's for
    ["Pen is to write as knife is to ___.", "cut", ["fork", "kitchen", "sharp"], "What it's for.", "What it's for"],
    ["Broom is to sweep as shovel is to ___.", "dig", ["dirt", "hole", "garden"], "What it's for.", "What it's for"],
    ["Eye is to see as ear is to ___.", "hear", ["nose", "earring", "sound"], "What it's for.", "What it's for"],
    ["Key is to lock as password is to ___.", "account", ["secret", "hacker", "keyboard"], "What it opens.", "What it's for"],
    // controls it
    ["Remote is to TV as steering wheel is to ___.", "car", ["driver", "road", "horn"], "What it controls.", "Controls it"],
    ["Controller is to console as mouse is to ___.", "computer", ["cheese", "cat", "keyboard"], "What it controls.", "Controls it"],
    ["Thermostat is to heat as light switch is to ___.", "lamp", ["wall", "finger", "dark"], "What it controls.", "Controls it"],
    // sound it makes
    ["Dog is to bark as cat is to ___.", "meow", ["mouse", "whisker", "tail"], "The sound it makes.", "Sound it makes"],
    ["Cow is to moo as snake is to ___.", "hiss", ["slither", "fang", "egg"], "The sound it makes.", "Sound it makes"],
    ["Lion is to roar as owl is to ___.", "hoot", ["night", "fly", "feather"], "The sound it makes.", "Sound it makes"],
    ["Bell is to ring as drum is to ___.", "boom", ["stick", "band", "loud"], "The sound it makes.", "Sound it makes"],
    // turned up
    ["Warm is to hot as cool is to ___.", "freezing", ["warm", "breeze", "fan"], "The same thing, turned all the way up.", "Turned up"],
    ["Happy is to thrilled as sad is to ___.", "heartbroken", ["glad", "tears", "calm"], "The same feeling, turned all the way up.", "Turned up"],
    ["Big is to huge as small is to ___.", "tiny", ["large", "size", "mouse"], "The same thing, turned all the way up.", "Turned up"],
    ["Drizzle is to downpour as breeze is to ___.", "hurricane", ["kite", "fan", "calm"], "The same weather, turned all the way up.", "Turned up"],
    ["Giggle is to laugh as whisper is to ___.", "shout", ["secret", "ear", "quiet"], "The quiet version and the loud version.", "Turned up"],
    // same meaning
    ["Big is to large as fast is to ___.", "quick", ["slow", "race", "car"], "They mean the same thing.", "Same meaning"],
    ["Smart is to clever as angry is to ___.", "mad", ["happy", "red", "shout"], "They mean the same thing.", "Same meaning"],
    ["Begin is to start as finish is to ___.", "end", ["race", "first", "line"], "They mean the same thing.", "Same meaning"],
    // type of
    ["Rose is to flower as oak is to ___.", "tree", ["acorn", "leaf", "wood"], "What kind of thing it is.", "Type of"],
    ["Robin is to bird as salmon is to ___.", "fish", ["pink", "river", "bear"], "What kind of thing it is.", "Type of"],
    ["Guitar is to instrument as soccer is to ___.", "sport", ["ball", "goal", "team"], "What kind of thing it is.", "Type of"],
    ["Mars is to planet as sun is to ___.", "star", ["moon", "hot", "sky"], "What kind of thing it is.", "Type of"],
    // where they work
    ["Chef is to kitchen as teacher is to ___.", "classroom", ["student", "homework", "chalk"], "Where they work.", "Where they work"],
    ["Actor is to stage as athlete is to ___.", "stadium", ["team", "medal", "sneakers"], "Where they perform.", "Where they work"],
    ["Pilot is to cockpit as farmer is to ___.", "field", ["tractor", "cow", "hat"], "Where they work.", "Where they work"],
    // what comes next
    ["Monday is to Tuesday as June is to ___.", "July", ["May", "summer", "month"], "What comes next.", "What comes next"],
    ["Gold is to silver as first is to ___.", "second", ["third", "medal", "winner"], "What comes next.", "What comes next"],
    ["Breakfast is to lunch as morning is to ___.", "afternoon", ["night", "sunrise", "cereal"], "What comes next.", "What comes next"],
  ];
  // link types close enough to be mixed up; a "Which link?" gate never offers two from the same group
  const ANALOGY_LINKS = [
    ["Opposites"], ["Same meaning", "Turned up"], ["Baby to grown-up", "Turns into", "Made from"],
    ["What it covers"], ["Who's in charge", "Controls it"], ["Tool for the job", "What it's for"],
    ["Part of a whole", "Group name", "Type of"], ["Where it lives", "Where it's kept", "Where they work"],
    ["What it measures"], ["The fix"], ["Who they help"], ["Sound it makes"], ["What comes next"],
  ];

  // ======================= Tense Trouble =======================
  const TENSE_LESSON = [
    ["Past", "ate", "It already happened.", "The robot ate seventeen tacos."],
    ["Present", "eats", "It happens regularly, or it's true now.", "The robot eats tacos every Tuesday."],
    ["Future", "will eat", "It hasn't happened yet.", "The robot will eat seventeen tacos."],
    ["Present continuous", "is eating", "It's happening right now.", "The robot is eating seventeen tacos."],
    ["Present perfect", "has eaten", "It happened before now and still matters now.", "The robot has eaten all the tacos."],
    ["Past perfect", "had eaten", "It happened before another past moment.", "The robot had eaten the tacos before Dad got home."],
  ];
  // one tiny tense change, a different meaning. ok is the index (0 or 1) of the sentence that answers q.
  const PAIRS = [
    { sit: "Mom: \"Who ate the last slice of cake?\"", q: "Which one is a confession?", s: ["I ate it.", "I will eat it."], ok: 0, why: "\"Ate\" is past: it already happened. \"Will eat\" is future: the cake is still alive, but not for long." },
    { sit: "Coach: \"Did you finish your laps?\"", q: "Which one means you're done?", s: ["I have finished my laps.", "I am finishing my laps."], ok: 0, why: "\"Have finished\" (present perfect) means it's done. \"Am finishing\" (present continuous) means you're still running." },
    { sit: "Dad: \"Where's my homework folder? Where's the dog?\"", q: "Which one means Dad can still save the homework?", s: ["The dog is eating your homework.", "The dog ate your homework."], ok: 0, why: "\"Is eating\" means it's happening right now, so there's still time. \"Ate\" means it's already gone." },
    { sit: "Friend: \"Can I get a ride to the party with you?\"", q: "Which one means you can still say yes?", s: ["I went to the party.", "I'm going to the party."], ok: 1, why: "\"I'm going\" is a plan for the future. \"I went\" means the party is already over." },
    { sit: "Grandma: \"Do you play the piano?\"", q: "Which one means you still play?", s: ["I play the piano.", "I played the piano."], ok: 0, why: "Simple present (\"play\") is for habits and things true now. \"Played\" sounds like you stopped." },
    { sit: "Teacher: \"What happened to your essay?\"", q: "Which one means the essay is safe?", s: ["I was finishing the essay when the power went out.", "I had finished the essay when the power went out."], ok: 1, why: "\"Had finished\" (past perfect) means it was done before the power cut. \"Was finishing\" means you were in the middle of it. Uh-oh." },
    { sit: "You're looking under the couch cushions.", q: "Which one means your phone is STILL lost?", s: ["I lost my phone.", "I have lost my phone."], ok: 1, why: "Present perfect (\"have lost\") connects the past to right now: still lost. \"I lost my phone\" is just a past event. Maybe you found it." },
    { sit: "You text Dad about your room.", q: "Which one means Dad can go and check it now?", s: ["I will clean my room.", "I cleaned my room."], ok: 1, why: "\"Cleaned\" is past: done. \"Will clean\" is a promise Dad has heard before." },
    { sit: "You're running to the bus stop.", q: "Which one means you can still catch it?", s: ["The bus is leaving.", "The bus left."], ok: 0, why: "\"Is leaving\" is happening right now, so run! \"Left\" means it's already gone." },
    { sit: "Your friend: \"Why didn't you answer my call?\"", q: "Which one means the call came in the middle of your nap?", s: ["I slept when you called.", "I was sleeping when you called."], ok: 1, why: "Past continuous (\"was sleeping\") means it was already in progress when the call came. \"Slept when you called\" sounds like the call made you fall asleep." },
    { sit: "Family dinner. You're running late.", q: "Which one means there'll be no food left for you?", s: ["We will be eating when you arrive.", "We will have eaten by the time you arrive."], ok: 1, why: "Future perfect (\"will have eaten\") means it'll be finished before you get there. \"Will be eating\" means you can still grab a plate." },
    { sit: "Your friend is about to sit on your bed.", q: "Which one should make them check the blanket first?", s: ["I used to have a pet snake.", "I have a pet snake."], ok: 1, why: "\"I have\" is present: the snake lives here now. \"Used to have\" means it's in the past." },
    { sit: "You're heading out the door.", q: "Which one means you need an umbrella right now?", s: ["It rained.", "It's raining."], ok: 1, why: "\"It's raining\" (present continuous) is happening now. \"It rained\" is over." },
    { sit: "Your friend is late. Again.", q: "Which one means you're still standing there, annoyed?", s: ["I've been waiting for an hour.", "I waited for an hour."], ok: 0, why: "Present perfect continuous (\"have been waiting\") started in the past and is still going. \"Waited\" means you already gave up." },
    { sit: "Your little brother wants a cookie.", q: "Which one means they're ready to eat?", s: ["The cookies are baking.", "The cookies have baked."], ok: 1, why: "\"Have baked\" means they're done. \"Are baking\" means they're still in the oven. Patience." },
    { sit: "Mom, about your brother and the TV remote:", q: "Which one is a warning about a habit?", s: ["My brother breaks things.", "My brother broke something."], ok: 0, why: "Simple present (\"breaks\") describes a habit, something that keeps happening. \"Broke\" is one past event." },
    { sit: "Your friend needs to talk tonight.", q: "Which one is a promise?", s: ["I called you when I got home.", "I'll call you when I get home."], ok: 1, why: "\"I'll call\" is future: a promise. \"I called\" already happened." },
    { sit: "Movie night at the theatre.", q: "Which one means you missed the beginning?", s: ["The movie had started when we arrived.", "The movie started when we arrived."], ok: 0, why: "Past perfect (\"had started\") means it began before you got there. \"Started when we arrived\" means it began the moment you sat down." },
  ];
  // Silly Sentence Time Machine: random nonsense sentences, sent through time.
  const TM_SUBJECTS = ["the robot", "Grandma", "my little brother", "a confused pigeon", "Dad", "the principal", "a tiny dragon", "my math teacher", "the cat next door", "Coach"];
  // [base, he/she form, past, past participle, -ing]
  const TM_VERBS = [
    ["eat", "eats", "ate", "eaten", "eating"], ["throw", "throws", "threw", "thrown", "throwing"], ["sing to", "sings to", "sang to", "sung to", "singing to"],
    ["bring", "brings", "brought", "brought", "bringing"], ["catch", "catches", "caught", "caught", "catching"], ["hide", "hides", "hid", "hidden", "hiding"],
    ["build", "builds", "built", "built", "building"], ["draw", "draws", "drew", "drawn", "drawing"], ["buy", "buys", "bought", "bought", "buying"],
    ["teach", "teaches", "taught", "taught", "teaching"], ["juggle", "juggles", "juggled", "juggled", "juggling"], ["write about", "writes about", "wrote about", "written about", "writing about"],
    ["feed", "feeds", "fed", "fed", "feeding"], ["find", "finds", "found", "found", "finding"], ["ride", "rides", "rode", "ridden", "riding"],
  ];
  const TM_OBJECTS = ["seventeen tacos", "a rubber chicken", "the school bus", "a very angry pineapple", "a karaoke machine", "forty-two pancakes",
    "the Wi-Fi password", "a sleepy hamster", "a trophy made of cheese", "a skateboarding llama"];
  // the "-ed" mistake for irregular verbs, e.g. eated, throwed (only used when the real past is different)
  const edForm = (base) => { const [v, ...rest] = base.split(" "); return [(v.endsWith("e") ? v + "d" : v + "ed"), ...rest].join(" "); };
  const TARGETS = [
    { id: "past", label: "Send it to the PAST", cue: "Yesterday,", make: (V) => ({ ok: V[2], no: [V[2] === edForm(V[0]) ? V[0] : edForm(V[0]), V[1], "will " + V[2]] }),
      why: (V) => `Simple past: "${V[2]}". ${V[2] !== edForm(V[0]) ? `"${V[0].split(" ")[0]}" is irregular, so it's not "${edForm(V[0]).split(" ")[0]}".` : "It's a regular verb, so add -ed."}` },
    { id: "future", label: "Send it to the FUTURE", cue: "Tomorrow,", make: (V) => ({ ok: "will " + V[0], no: ["will " + V[2], V[2], "is " + V[0]] }),
      why: (V) => `Future: "will" + the base verb, so "will ${V[0]}". Never "will ${V[2]}".` },
    { id: "now", label: "Make it happen RIGHT NOW", cue: "Right now,", make: (V) => ({ ok: "is " + V[4], no: [V[4], "is " + V[0], V[2]] }),
      why: (V) => `Present continuous: "is" + the -ing verb, so "is ${V[4]}". Leave out "is" and the sentence breaks.` },
    { id: "perfect", label: "Make it happen BEFORE NOW", cue: "Since lunch,", make: (V) => ({ ok: "has " + V[3], no: [V[2] !== V[3] ? "has " + V[2] : "has " + V[0], "have " + V[3], "is " + V[3]] }),
      why: (V) => `Present perfect: "has" + the past participle, so "has ${V[3]}". With "since", you need has or have.` },
    { id: "neg", label: "Make it NEGATIVE (past)", cue: "Yesterday,", make: (V) => ({ ok: "didn't " + V[0], no: ["didn't " + V[2], "not " + V[2], "doesn't " + V[2]] }),
      why: (V) => `After "didn't", use the base verb: "didn't ${V[0]}". "Didn't" already shows it's past.` },
    { id: "question", label: "Make it a QUESTION (past)", full: true },
  ];

  // The Time Machine's look for each destination: dial angle, colour, and what's on the other side of the portal
  const TM_LOOK = {
    past:     { deg: -62, icon: "🦕", era: "THE PAST", short: "PAST" },
    neg:      { deg: -62, icon: "🚫", era: "THE PAST (NOT!)", short: "PAST" },
    question: { deg: -62, icon: "❓", era: "THE PAST?", short: "PAST" },
    perfect:  { deg: -22, icon: "⏪", era: "BEFORE NOW", short: "BEFORE NOW" },
    now:      { deg: 20, icon: "⏱️", era: "RIGHT NOW", short: "NOW" },
    future:   { deg: 62, icon: "🚀", era: "THE FUTURE", short: "FUTURE" },
  };
  let tmDeg = 0;
  const TM_DIAL = `<svg class="tm-dial" viewBox="0 0 140 84" aria-hidden="true">
      <path d="M14 76 A56 56 0 0 1 126 76" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-width="10" stroke-linecap="round"/>
      <path d="M14 76 A56 56 0 0 1 126 76" fill="none" stroke="url(#tmArc)" stroke-width="4" stroke-linecap="round"/>
      <defs><linearGradient id="tmArc"><stop offset="0" stop-color="#F5B04A"/><stop offset=".5" stop-color="#5EEA9A"/><stop offset="1" stop-color="#4FD8FF"/></linearGradient></defs>
      <text x="16" y="40" font-size="8" font-weight="900" fill="currentColor">PAST</text><text x="70" y="13" text-anchor="middle" font-size="8" font-weight="900" fill="currentColor">NOW</text>
      <text x="124" y="40" text-anchor="end" font-size="8" font-weight="900" fill="currentColor">FUTURE</text>
      <g class="tm-needle"><path d="M70 76 L67 30 L70 22 L73 30Z" fill="#FF5A6E"/><circle cx="70" cy="76" r="7" fill="#fff"/><circle cx="70" cy="76" r="3" fill="#FF5A6E"/></g></svg>`;
  const TM_KIND = { tm: "Time Machine", pairs: "Tense Trouble", spot: "Simile, metaphor or analogy?", finish: "Finish the analogy" };

  // ======================= the game =======================
  const KEY = "robodad.grammar";
  const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY) || "{}"); return { xp: d.xp || 0, bestStreak: d.bestStreak || 0, best: d.best || {} }; } catch { return { xp: 0, bestStreak: 0, best: {} }; } };
  const save = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} };
  const SAY = {
    right: ["Nailed it!", "That's my kid.", "Grammar genius.", "Correct! Your English teacher just felt a disturbance in the Force.", "Boom."],
    wrong: ["Not quite.", "Close, but no taco.", "Plot twist: that's not it.", "Nope. Here's the trick."],
  };
  let box = null, bridge = null, tab = "compare", spin = null, round = null;

  function stats(){ const d = load(); return `<div class="v-stats"><span>⭐ ${d.xp} XP</span><span>🔥 Best streak ${d.bestStreak}</span></div>${bridge?.badges ? bridge.badges() : ""}`; }

  function render(){
    box.parentElement.querySelectorAll("[data-gtab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.gtab === tab)));
    round = null;
    if (tab === "compare") renderCompare(); else renderTense();
  }
  function renderCompare(){
    if (!spin) newSpin();
    const { subj, q, img } = spin;
    box.innerHTML = `${stats()}
      <div class="v-card g-card-spin"><span class="v-k">🎰 The Comparison Machine</span>
        <div class="g-reels"><span>${esc(cap(subj))}</span><span>${esc(q)}</span><span>${esc(img)}</span></div>
        <div class="g-result"><p><b>Simile:</b> ${esc(cap(subj))} is <mark>as</mark> ${esc(q)} <mark>as</mark> ${esc(img)}.</p>
        <p><b>Metaphor:</b> ${esc(cap(subj))} <mark>is</mark> ${esc(img)}.</p></div>
        <p class="small">See it? The simile needs "as… as". The metaphor drops it and just says it <i>is</i>. Neither one explains anything, so neither is an analogy.</p>
        <div class="row"><button class="primary" type="button" data-gact="spin">🎰 Spin again</button>
          <button class="ghost" type="button" data-gact="mine">Write my own, Dad checks it</button></div></div>
      <div class="g-plays"><button class="primary" type="button" data-gact="play-spot">Play: Simile, metaphor or analogy?</button>
        <button class="primary" type="button" data-gact="play-finish">Play: Finish the analogy</button></div>
      <details class="v-card g-guide"><summary class="v-k">Dad's quick guide: simile vs metaphor vs analogy</summary>${COMPARE_LESSON.map(([n, d, ex]) => `<p><b>${n}:</b> ${d}<br><i>${esc(ex)}</i></p>`).join("")}</details>`;
  }
  function newSpin(){ const q = pick(Object.keys(QUALITIES)); spin = { subj: pick(SUBJECTS), q, img: pick(QUALITIES[q]) }; }
  function renderTense(){
    box.innerHTML = `${stats()}
      <div class="g-plays"><button class="primary" type="button" data-gact="play-pairs">Play: Tense Trouble</button>
        <button class="primary" type="button" data-gact="play-tm">Play: Time Machine</button></div>
      <p class="small">Tense Trouble: one tiny tense change, a totally different meaning. Time Machine: Dad spins a silly sentence, and you send it through time.</p>
      <details class="v-card g-guide" open><summary class="v-k">Dad's time map: six tenses</summary>
        <div class="g-tenses">${TENSE_LESSON.map(([n, f, use, ex]) => `<div><b>${n}</b> · <mark>${esc(f)}</mark><br><small>${esc(use)}</small><br><i>${esc(ex)}</i></div>`).join("")}</div></details>`;
  }

  // ---------- rounds: 8 multiple-choice questions ----------
  function questions(kind){
    if (kind === "spot") return shuffle(SPOT).slice(0, 8).map(([t, k, why]) => ({ head: "Simile, metaphor or analogy?", prompt: t, opts: ["Simile", "Metaphor", "Analogy"], ok: KIND_NAME[k], why, keep: true, view: "bins" }));
    if (kind === "finish") return shuffle(FINISH).slice(0, 8).map(([t, ok, no, why]) => ({ head: "Finish the analogy", prompt: t, opts: shuffle([ok, ...no]), ok, why: `${ok[0].toUpperCase() + ok.slice(1)}. The link: ${why.charAt(0).toLowerCase() + why.slice(1)}` }));
    if (kind === "pairs") return shuffle(PAIRS).slice(0, 8).map(p => ({ head: p.sit, prompt: p.q, opts: p.s, ok: p.s[p.ok], why: p.why, keep: true, sentences: true, view: "chat", sit: p.sit }));
    // time machine
    return Array.from({ length: 8 }, (_, i) => {
      const subj = pick(TM_SUBJECTS), V = pick(TM_VERBS), obj = pick(TM_OBJECTS), T = TARGETS[i % TARGETS.length];
      const base = `${cap(subj)} ${V[1]} ${obj}.`;
      if (T.full) {
        const ok = `Did ${subj} ${V[0]} ${obj}?`;
        return { head: `${T.label}: "${base}"`, prompt: "Pick the right question:", ok, sentences: true, view: "tm", target: T.id, label: T.label, base, full: true,
          opts: shuffle([ok, `Did ${subj} ${V[2]} ${obj}?`, `${cap(V[2].split(" ")[0])} ${subj}${V[2].includes(" ") ? " " + V[2].split(" ").slice(1).join(" ") : ""} ${obj}?`, `Does ${subj} ${V[2]} ${obj}?`]),
          why: `Past questions start with "Did", then the base verb: "Did ${subj} ${V[0]}…?" "Did" already carries the past.` };
      }
      const m = T.make(V);
      return { head: `${T.label}: "${base}"`, prompt: `${T.cue} ${subj} ___ ${obj}.`, ok: m.ok, opts: shuffle([m.ok, ...m.no]), why: T.why(V),
        view: "tm", target: T.id, label: T.label, base, cue: T.cue, subj, obj };
    });
  }
  function startRound(kind){ round = { kind, qs: questions(kind), n: 0, score: 0, streak: 0, top: 0, xp: 0, done: false }; ask(); }
  // Tense Trouble is a text thread: the situation arrives as a message and your answer is the reply you send.
  // Simile, metaphor or analogy is a sorting game: the sentence rides in on a belt and you drop it in a bin.
  const BIN_HINT = { Simile: "uses like or as", Metaphor: "says it IS", Analogy: "explains how" };
  const sitParts = (sit) => { const m = String(sit).match(/^([A-Za-z ]{2,20}): ?["\u201C](.*)["\u201D]$/); return m ? { who: cap(m[1]), text: m[2] } : { who: "", text: String(sit) }; };
  function ask(){
    const R = round, q = R.qs[R.n]; R.done = false;
    const stats = `<div class="v-stats"><span>Question ${R.n + 1} of ${R.qs.length}</span><span>✅ ${R.score}</span><span>🔥 ${R.streak}</span><span>⭐ +${R.xp}</span></div>`;
    const foot = `<p id="gMsg" class="brain-msg" role="status" aria-live="polite"></p>
      <div class="row" id="gNext"><button class="ghost" type="button" data-gact="quit">Back</button></div>`;
    if (q.view === "chat") {
      const { who, text } = sitParts(q.sit);
      box.innerHTML = `${stats}<div class="g-chat">
        ${who ? `<div class="g-msg in"><small>${esc(who)}</small><p>${esc(text)}</p></div>` : `<p class="g-scene">${esc(text)}</p>`}
        <p class="g-ask">${esc(q.prompt)} <span>Tap the reply you'd send.</span></p>
        <div class="g-replies">${q.opts.map((o, k) => `<button type="button" class="g-msg out" data-gpick="${k}">${esc(o)}</button>`).join("")}</div>
        <div class="g-react" id="gReact" aria-live="polite"></div></div>${foot}`;
    } else if (q.view === "bins") {
      box.innerHTML = `${stats}<p class="g-head">${esc(q.head)}</p>
        <div class="g-belt"><div class="g-card" id="gCard">${esc(q.prompt)}</div></div>
        <p class="g-hintline">Drag the sentence into a bin, or tap a bin.</p>
        <div class="g-bins">${q.opts.map((o, k) => `<button type="button" class="g-bin g-bin-${o.toLowerCase()}" data-gpick="${k}"><span class="g-bin-ic" aria-hidden="true">${o === "Simile" ? "≈" : o === "Metaphor" ? "=" : "⚙"}</span><b>${o}</b><small>${BIN_HINT[o]}</small></button>`).join("")}</div>${foot}`;
      wireDrag();
    } else if (q.view === "tm") {
      const T = TM_LOOK[q.target] || TM_LOOK.now, from = tmDeg;
      const fuel = Array.from({ length: R.qs.length }, (_, i) => `<i class="${i < R.score ? "on" : i < R.n ? "off" : ""}"></i>`).join("");
      const out = q.full ? `<span class="tm-slot wide" id="tmSlot">? ? ?</span>`
        : `${esc(q.cue)} ${esc(q.subj)} <span class="tm-slot" id="tmSlot">? ? ?</span> ${esc(q.obj)}.`;
      box.innerHTML = `${stats}
        <div class="tm tm-${q.target}" id="tmBox">
          <div class="tm-head"><span class="tm-dest">${T.icon} ${esc(q.label)}</span>
            <span class="tm-fuel" role="img" aria-label="Fuel: ${R.score} of ${R.qs.length} jumps landed">${fuel}</span></div>
          <div class="tm-body">
            <div class="tm-left">${TM_DIAL}<b class="tm-era">${T.era}</b></div>
            <div class="tm-portal" aria-hidden="true"><i></i><i></i><i></i><span>${T.icon}</span></div>
          </div>
          <div class="tm-screen">
            <small>INPUT</small><p class="tm-in">${esc(q.base)}</p>
            <small>OUTPUT · ${T.short}</small><p class="tm-out">${out}</p>
          </div>
          <div class="tm-stamp" id="tmStamp" aria-hidden="true"></div>
          <div class="tm-burst" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--a:${i * 360 / 14}deg"></i>`).join("")}</div>
        </div>
        <p class="g-hintline">${q.full ? "Pick the question that works." : "Pick the verb that fits the gap."} Load it into the machine.</p>
        <div class="tm-opts${q.full ? " wide" : ""}">${q.opts.map((o, k) => `<button type="button" class="tm-opt" data-gpick="${k}"><span aria-hidden="true">⚡</span>${esc(o)}</button>`).join("")}</div>${foot}`;
      const needle = box.querySelector(".tm-needle");
      if (needle) { needle.style.transform = `rotate(${from}deg)`; requestAnimationFrame(() => requestAnimationFrame(() => { needle.style.transform = `rotate(${T.deg}deg)`; })); }
      tmDeg = T.deg;
    } else {
      box.innerHTML = `${stats}
        <p class="g-head">${esc(q.head)}</p><p class="brain-q">${esc(q.prompt)}</p>
        <div class="v-opts${q.sentences ? " g-wide" : ""}">${q.opts.map((o, k) => `<button type="button" data-gpick="${k}">${esc(o)}</button>`).join("")}</div>${foot}`;
    }
    box.querySelector("[data-gpick]")?.focus();
  }
  function wireDrag(){
    const card = box.querySelector("#gCard"); if (!card) return;
    let sx = 0, sy = 0, on = false, over = null;
    const binAt = (x, y) => { card.style.pointerEvents = "none"; const el = document.elementFromPoint(x, y); card.style.pointerEvents = ""; return el && el.closest ? el.closest(".g-bin") : null; };
    card.addEventListener("pointerdown", (e) => { if (round?.done) return; on = true; sx = e.clientX; sy = e.clientY; card.setPointerCapture(e.pointerId); card.classList.add("drag"); });
    card.addEventListener("pointermove", (e) => {
      if (!on) return; card.style.transform = `translate(${e.clientX - sx}px, ${e.clientY - sy}px) rotate(${(e.clientX - sx) / 20}deg)`;
      const b = binAt(e.clientX, e.clientY); if (b !== over) { over?.classList.remove("over"); over = b; over?.classList.add("over"); }
    });
    const end = (e) => {
      if (!on) return; on = false; card.classList.remove("drag"); over?.classList.remove("over");
      const b = binAt(e.clientX, e.clientY); card.style.transform = "";
      if (b && !b.disabled) b.click();
    };
    card.addEventListener("pointerup", end); card.addEventListener("pointercancel", () => { on = false; card.classList.remove("drag"); card.style.transform = ""; });
  }
  function answer(k){
    const R = round; if (!R || R.done) return; R.done = true;
    const q = R.qs[R.n], right = q.opts[k] === q.ok;
    box.querySelectorAll("[data-gpick]").forEach((b, i) => { b.disabled = true; if (q.opts[i] === q.ok) b.classList.add("ok"); else if (i === k) b.classList.add("bad"); });
    if (right) { R.score++; R.streak++; R.top = Math.max(R.top, R.streak); R.xp += 10 + Math.min(R.streak - 1, 5) * 2; } else R.streak = 0;
    window.RDWin?.(box, right, `<span>Question ${R.n + 1} of ${R.qs.length}</span><span>✅ ${R.score}</span><span>🔥 ${R.streak}</span><span>⭐ +${R.xp}</span>`);
    if (q.view === "chat") {
      const { who } = sitParts(q.sit), name = who || "They";
      box.querySelectorAll(".g-replies .g-msg")[k]?.classList.add("sent");
      const r = box.querySelector("#gReact");
      if (r) r.innerHTML = `<div class="g-msg in"><small>${esc(name)}</small><p>${esc(pick(right ? ["Got it, thanks! 👍", "Perfect, that's what I needed to know.", "Ahh, that makes sense."] : ["Wait... that's not what I meant. 🤨", "Hmm. That changes things.", "Um. Did you read my message?"]))}</p></div>`;
    } else if (q.view === "bins") box.querySelector("#gCard")?.classList.add(right ? "in-ok" : "in-bad");
    else if (q.view === "tm") {
      const tm = box.querySelector("#tmBox"), slot = box.querySelector("#tmSlot"), stamp = box.querySelector("#tmStamp");
      if (slot) slot.innerHTML = right ? esc(q.ok) : `<s>${esc(q.opts[k])}</s> ${esc(q.ok)}`;
      slot?.classList.add(right ? "ok" : "bad");
      if (stamp) stamp.textContent = right ? pick(["TIME JUMP!", "NAILED THE LANDING!", "HISTORY: INTACT", "WHOOSH!"]) : pick(["PARADOX!", "TIMELINE GLITCH!", "WRONG CENTURY!"]);
      if (tm) { tm.classList.remove("warp", "glitch"); void tm.offsetWidth; tm.classList.add(right ? "warp" : "glitch"); }
      const cells = box.querySelectorAll(".tm-fuel i"); if (cells[R.n]) cells[R.n].className = right ? "on pop" : "off";
      if (right) window.RoboSfx?.play("boatGo"); else window.RoboSfx?.play("zombie");
    }
    if (right && R.streak === 5) { try { window.RoboXP?.track("streak5"); } catch {} }
    box.querySelector("#gMsg").textContent = `${pick(right ? SAY.right : SAY.wrong)} ${q.why}`;
    const last = R.n + 1 >= R.qs.length;
    box.querySelector("#gNext").innerHTML = `<button class="primary" type="button" data-gact="next">${last ? "See results" : "Next"}</button>
      <button class="ghost" type="button" data-gact="ask">Ask Dad why</button>`;
    box.querySelector("[data-gact=next]").focus();
  }
  function finish(){
    const R = round, d = load();
    const firstBest = R.score > (d.best[R.kind] || 0);
    d.xp += R.xp; d.bestStreak = Math.max(d.bestStreak, R.top); d.best[R.kind] = Math.max(d.best[R.kind] || 0, R.score); save(d);
    bridge.record?.("round", R.kind, R.score);
    bridge.arcade?.(R.score === 8 ? 10 : R.score >= 6 ? 6 : 2);
    const verdict = R.score === 8 ? "Perfect round! Your English teacher would frame this." : R.score >= 6 ? "Strong round. Dad's impressed." : R.score >= 4 ? "Not bad. One more round and it'll click." : "Tricky one. Read the time map, then try again.";
    if (window.RoboXP) {
      const bonus = 10 + (R.score === 8 ? 20 : 0);
      const ev = ["gram"]; if (R.kind === "tm") ev.push("tm"); if (R.score >= 6) ev.push("gram_good");
      window.RoboXP.award("grammar", R.xp + bonus, { quiet: true, finished: true, events: ev });
      box.innerHTML = "";
      window.RoboXP.results(box, {
        title: R.score === 8 ? "Perfect round!" : R.score >= 6 ? "Strong round!" : R.score >= 4 ? "Round complete" : "Tricky one!",
        score: R.score, total: R.qs.length, xp: R.xp + bonus, won: R.score >= 4, dad: "professor", say: verdict,
        lines: [`${esc(TM_KIND[R.kind] || "Grammar")} · best streak ${R.top}`, firstBest ? `🏅 New personal best: ${R.score}/8` : `Your best here: ${d.best[R.kind]}/8`, `+${bonus} XP round bonus${R.score === 8 ? " (perfect!)" : ""}`],
        buttons: `<button class="primary" type="button" data-gact="again">Play again</button><button class="ghost" type="button" data-gact="quit">Back</button>`,
      });
      round = { kind: R.kind, over: true };
      box.querySelector("[data-gact=again]")?.focus();
      return;
    }
    box.innerHTML = `${stats()}<div class="v-card"><p class="brain-q">${R.score}/8 · +${R.xp} XP</p><p>${verdict}</p><p>Best streak this round: ${R.top} · your best here: ${d.best[R.kind]}/8</p></div>
      <div class="row"><button class="primary" type="button" data-gact="again">Play again</button><button class="ghost" type="button" data-gact="quit">Back</button></div>`;
    round = { kind: R.kind, over: true };
  }

  function onClick(e){
    const t = e.target.closest("button"); if (!t || !box.contains(t)) return;
    if (t.dataset.gpick !== undefined) return answer(+t.dataset.gpick);
    const a = t.dataset.gact;
    if (a === "spin") { bridge.record?.("spin"); newSpin(); renderCompare(); box.querySelector(".g-card-spin")?.classList.add("spinning"); }
    else if (a === "mine") bridge.ask("Is this a simile, a metaphor or an analogy? Check mine and tell me how to make it better: ");
    else if (a?.startsWith("play-")) startRound(a.slice(5));
    else if (a === "next") { round.n++; round.n >= round.qs.length ? finish() : ask(); }
    else if (a === "again") startRound(round.kind);
    else if (a === "quit") render();
    else if (a === "ask") { const q = round.qs[round.n]; bridge.ask(`Grammar question: "${q.prompt}" The answer is "${q.ok}". Can you explain why, with another example?`); }
  }

  window.GRAMMAR = { COMPARE_LESSON, SUBJECTS, QUALITIES, SPOT, FINISH, ANALOGY_LINKS, TENSE_LESSON, PAIRS, TM_SUBJECTS, TM_VERBS, TM_OBJECTS, TARGETS, questions };
  window.GrammarGame = {
    open(container, br){
      if (box !== container) { container.addEventListener("click", onClick); }
      box = container; bridge = br; render();
    },
    tab(name){ tab = name; render(); },
    // straight into a round from the Play hub: tm, pairs, spot or finish
    play(kind){ if (!box || !["tm", "pairs", "spot", "finish"].includes(kind)) return; tab = kind === "tm" || kind === "pairs" ? "tense" : "compare"; render(); startRound(kind); },
  };
})();
