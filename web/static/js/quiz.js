// Professor Quizzleworth's question bank: animal facts, nonsense and the
// occasional trick question. The first answer listed is the right one; the
// order is shuffled when asked.

export const QUESTIONS = [
  ['What shape are a goat\'s pupils?', 'Rectangular', 'Round', 'Star-shaped', 'Heart-shaped'],
  ['How many stomach compartments does a sheep have?', 'Four', 'One', 'Seven', 'It\'s complicated'],
  ['What is a group of frogs called?', 'An army', 'A choir', 'A hopscotch', 'A gentlemen\'s club'],
  ['How many hours a day can a cat sleep?', 'Up to 16', 'About 2', 'Exactly 24', 'Cats never sleep, they plot'],
  ['What is a baby goat called?', 'A kid', 'A goatling', 'A billy-bit', 'A snackling'],
  ['Which sense is a dog\'s superpower?', 'Smell', 'Taste', 'Telepathy', 'Fashion'],
  ['Frogs drink water by…', 'Absorbing it through their skin', 'Using a tiny cup', 'Sipping through a straw', 'Asking politely'],
  ['What do you call a group of kittens?', 'A kindle', 'A fluffle', 'A purrade', 'A meowtiny'],
  ['Why do cats knock things off tables?', 'Curiosity and attention', 'Gravity research', 'Revenge', 'All of the above, honestly'],
  ['What is the fluffy coat of a sheep called?', 'Fleece', 'Fluff-suit', 'Cloud armour', 'Baa-lanket'],
  ['Puppies are born…', 'Blind and deaf', 'Wearing tiny hats', 'Already house-trained', 'Fluent in French'],
  ['What colour is a goat\'s milk?', 'White', 'Green', 'Goat-coloured', 'Plaid'],
  ['Which animal can jump about 20 times its body length?', 'A frog', 'A sheep', 'A sofa', 'A goat on a Monday'],
  ['A cat\'s purr vibrates at about…', '25 to 150 Hz', '10 kHz', 'Pure WiFi', 'The speed of nap'],
  ['Goats are excellent at…', 'Climbing', 'Tax returns', 'Ballet', 'Keeping secrets'],
  ['What is the best way to calm an angry neighbour?', 'Leave their lawn', 'Headbutt the gnome', 'Eat the begonias', 'Bleat louder'],
  ['How many legs does a sheep have?', 'Four', 'Three and a spare', 'Eight (when running)', 'Depends on the sweater'],
  ['Dogs sweat mostly through…', 'Their paw pads', 'Their ears', 'Their opinions', 'Tiny headbands'],
  ['What do frogs use to help swallow food?', 'Their eyeballs', 'A fork', 'Their top hat', 'Positive thinking'],
  ['A cat\'s whiskers are roughly as wide as…', 'Its body', 'A bus', 'Its tail is long', 'Its ego'],
  ['Which of these is NOT a real dog breed?', 'Fluffington Retriever', 'Beagle', 'Poodle', 'Dachshund'],
  ['Sheep can recognise…', 'Human faces', 'Prime numbers', 'Bad poetry', 'Wi-Fi passwords'],
  ['What is the national animal of Scotland?', 'The unicorn', 'The goat', 'The haggis', 'The angry neighbour'],
  ['Which animal invented the zoomies?', 'Nobody knows', 'Puppies', 'NASA', 'The Romans'],
  ['What is the correct number of snacks?', 'One more', 'Zero', 'Exactly three', 'Snacks are a social construct'],
  ['Which planet is closest to the Sun?', 'Mercury', 'Venus', 'Mars', 'Planet Kibble'],
  ['What is 7 × 8?', '56', '54', '78', 'A lot of treats'],
  ['What is frozen water called?', 'Ice', 'Crunchy water', 'Snow cone', 'Water that gave up'],
  ['Which is the largest ocean?', 'Pacific', 'Atlantic', 'Indian', 'The pond (to a frog)'],
  ['How many sides does a hexagon have?', 'Six', 'Five', 'Eight', 'Hex-actly enough'],
  ['What do bees make?', 'Honey', 'Jam', 'Bee-ttles', 'Small talk'],
  ['What gas do plants breathe in?', 'Carbon dioxide', 'Oxygen', 'Helium', 'Goat burps'],
  ['How many days are in a leap year?', '366', '365', '364', 'Every day is a leap day for a frog'],
  ['Which of these is a mammal?', 'A dolphin', 'A shark', 'A frog', 'A lawnmower'],
  ['What is the capital of France?', 'Paris', 'Lyon', 'Purris', 'Baguette City'],
  ['What colour do you get by mixing blue and yellow?', 'Green', 'Purple', 'Orange', 'Frog'],
  ['Which instrument has 88 keys?', 'Piano', 'Kazoo', 'Banjo', 'A very confused trumpet'],
  ['How many legs does a spider have?', 'Eight', 'Six', 'Ten', 'Too many'],
  ['A tadpole grows up to be a…', 'Frog', 'Goat', 'Tad', 'Pole'],
  ['What is the fastest land animal?', 'Cheetah', 'Puppy with zoomies', 'Sloth', 'Mail carrier being chased'],
  ['Why did the goat cross the road?', 'There was a tin can on the other side', 'To get to the other side', 'Insurance fraud', 'It didn\'t, it headbutted the road'],
  ['What does a cat call a cardboard box?', 'Home', 'Recycling', 'A boat', 'Furniture for humans'],
  ['What is the opposite of "fetch"?', 'Keep', 'Throw', 'Bark', 'Unfetch'],
  ['Which of these can a goat NOT eat safely?', 'Chocolate', 'Hay', 'Grass', 'Clover'],
  ['Hedgehogs, frogs and bears share which habit?', 'Hibernating', 'Knitting', 'Jazz', 'Speed-running'],
  ['How many hearts does an octopus have?', 'Three', 'One', 'Eight', 'Zero, it is cold-hearted'],
  ['What is a male sheep called?', 'A ram', 'A sheeple', 'A mutton-man', 'Kevin'],
  ['How do cats show they trust you?', 'Slow blinking', 'Paying rent', 'Barking', 'Signing a contract'],
  ['A group of crows is called…', 'A murder', 'A caw-cus', 'A feather party', 'A murmur'],
  ['Which animal is famous for "playing dead"?', 'Opossum', 'Goat', 'Frog in a top hat', 'Granny'],
];

export function pickQuestions(r, count) {
  const qs = r.shuffle(QUESTIONS).slice(0, count);
  return qs.map(([q, right, ...wrong]) => {
    const answers = r.shuffle([right, ...wrong]);
    return { q, answers, correct: answers.indexOf(right) };
  });
}

export const RIGHT_LINES = ['Correct! Splendid!', 'Indeed! A scholar!', 'Precisely! Gold star!', 'Ten points to the floof!', 'Remarkable! Are you sure you\'re an animal?'];
export const WRONG_LINES = ['Wrong! But adorably wrong.', 'Nope! The rubber chickens disagree.', 'Incorrect. I\'m disappointed in your ancestors.', 'Alas, no. Have a sad trombone.', 'Wrong! But you get points for confidence.'];
