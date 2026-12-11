/** Card data for Draw or Die. Pure data, no logic. */

export type Tier = 'regular' | 'spicy' | 'unhinged';

/** Wild cards whose rule changes what the app does (or what it reminds people of). */
export type WildFx =
  | 'speed' | 'steal' | 'enemyPick' | 'double' | 'truthOrDare'
  | 'traitor' | 'hostage' | 'encore' | 'dealersChoice' | 'halfTime';

export interface WildCard {
  name: string;
  rule: string;
  fx?: WildFx;
}

/** Everyday prompts with nothing rude about them, for an easier turn. */
const REGULAR: readonly string[] = [
  'Traffic jam', 'Karaoke night', 'Brain freeze', 'Flat tire', 'Sunburn', 'Food coma',
  'Selfie stick', 'Road trip', 'Jet lag', 'Photobomb', 'Blind date', 'Hot air balloon',
  'Roller coaster', 'Pizza delivery', 'Bad haircut', 'Wedding cake', 'Moving day', 'Group chat',
  'Parallel parking', 'Yoga class', 'Black Friday', 'Lost luggage', 'First day of school',
  'Midnight snack', 'Alarm clock', 'Bed head', 'Couch potato', 'Dog walker', 'Cat video',
  'Speed bump', 'Camping trip', 'Beach volleyball', 'Ice cream truck', 'Haunted house',
  'Snowball fight', 'Treasure map', 'Tooth fairy', 'Fire drill', 'Dentist appointment',
  'Coffee addict', 'Monday morning', 'Laundry day', 'Lawn mower', 'Garage sale', 'Surprise party',
  'Birthday candles', 'Lemonade stand', 'Tug of war', 'Hide and seek', 'Pillow fight',
  'Sleepwalking', 'Stage fright', 'Mic drop', 'Air guitar', 'Dad joke', 'Photo finish', 'Marathon',
  'Gym membership', "New Year's resolution", 'Wi-Fi password', 'Low battery', 'Spam email',
  'Video call', 'Autocorrect', 'Password reset', 'Elevator music', 'Fortune cookie', 'Food truck',
  'All-you-can-eat buffet', 'Leftovers', 'Burnt toast', 'Spilled coffee', 'Hiccups', 'Goosebumps',
  'Sweet tooth', 'Lost keys', 'Rush hour', 'Speeding ticket', 'Window shopping', 'Tourist trap',
  // Easier cards: plainer things to draw, for a quicker guess.
  'Birthday cake', 'Snowman', 'Fireworks', 'Campfire', 'Rainbow', 'Traffic light', 'Bubble bath',
  'Sandcastle', 'Scarecrow', 'Lighthouse', 'Popcorn', 'Hot dog', 'Ice cream cone', 'Skateboard',
  'Bowling', 'Fishing', 'Surfing', 'Juggling', 'Piggy bank', 'Shopping cart', 'Sunglasses',
  'Umbrella', 'Vending machine', 'Ferris wheel', 'Trampoline', 'Dog on a leash', 'Cat nap', 'Sunset',
  'Thunderstorm', 'Tornado', 'Volcano', 'Pirate ship', 'Mermaid', 'Unicorn', 'Zombie', 'Vampire',
  'Ghost', 'Astronaut', 'Cowboy', 'Wizard',
];

const SPICY: readonly string[] = [
  'OnlyFans model', 'Walk of shame', 'Booty call', 'Thirst trap', 'Sugar daddy', 'Strip poker',
  'Skinny dipping', 'Morning wood', 'Tinder date', 'Bachelor party', 'Stripper pole', 'Hickey',
  'Sexting', 'Friends with benefits', 'Drunk dialing your ex', 'Boob job', 'Brazilian wax',
  'Netflix and chill', 'Shotgunning a beer', 'Twerking', 'Lap dance', 'Nip slip',
  'Wet T-shirt contest', 'Drunk Vegas wedding', "Plumber's crack", 'Puking in an Uber',
  'Edible kicking in', 'Keg stand', 'Daddy issues', 'Gym crush', 'Dad bod', 'Tequila body shot',
  'Struggling with a bra clasp', 'Beer goggles', 'Situationship', 'Hangover from hell', 'Camel toe',
  'Tramp stamp', 'Nipple piercing', 'Booty shorts', 'Bikini wax', 'Spin the bottle',
  'Seven minutes in heaven', 'Speedo', 'Drunk crying in the bathroom', 'Hot tub hookup',
  'Moaning in yoga class', 'Sex on the beach', 'Sexy librarian', 'Beer bong', 'Whiskey dick',
  'Lingerie', 'Thong', 'Grinding at the club', 'Stripper glitter', 'Sugar mama',
  'Drunk munchies at 3am', 'Hangover IV drip', 'Sexy firefighter calendar', 'Dirty dancing',
  'Bachelorette penis straws', 'Lipstick on the collar', 'Wingwoman', 'Tinder Super Like', 'Rebound',
  'Making out in the Uber', 'Drunk tattoo', 'Body glitter', 'Mankini', 'Shower beer', 'Hot neighbor',
  'Bra on the ceiling fan', 'Boob sweat', 'Butt selfie', 'Pantsless Zoom call', 'Booty tattoo',
  'Sexy nurse costume', 'Breastaurant', 'Swiping right on your coworker', 'Penis-shaped cake',
  // Easier cards: plainer things to draw, for a quicker guess.
  'Bikini', 'French kiss', 'Beer belly', 'Wine drunk', 'Champagne toast', 'Hangover', 'Bar fight',
  'Bartender', 'Nightclub', 'Dance floor', 'Jello shots', 'Cocktail', 'Beer pong', 'Pool party',
  'Hot tub', 'Honeymoon', 'Wedding night', 'First kiss', 'Love letter', 'Heartbreak', 'Cheating',
  'Flirting', 'Winking at a stranger', 'Blowing a kiss', 'Mistletoe', "Valentine's Day",
  'Bubble butt', 'Six-pack abs', 'Cleavage', 'High heels', 'Fishnet stockings', 'Push-up bra',
  'Boxers', 'Nude beach', 'Streaker', 'Mooning', 'Pole dancer', 'Sexy cop', 'Bachelorette party',
  'One-night stand',
];

const UNHINGED: readonly string[] = [
  'Gay porn', 'Dick pic', 'Unsolicited dick pic', 'Butt plug', 'Vibrator', 'Dildo', 'Threesome',
  'Walking in on your parents', 'Furry convention', 'Foot fetish', 'Sex dungeon', 'Fleshlight',
  'Pegging', 'Glory hole', 'Blue balls', 'Chlamydia', 'Plan B', 'Sex tape', 'MILF', 'Cougar',
  'Sugar baby', 'Swingers party', 'Erection lasting 4+ hours', 'Roommate hears everything',
  'Nudes in the family group chat', 'Your browser history', 'Edging', 'Daddy kink',
  'Handcuffed to the bed', 'Premature ejaculation', 'Queef', 'Shart', 'Diarrhea on a first date',
  "Hooking up with your ex's sibling", 'Pornhub Premium', 'Step-sibling stuck in the dryer',
  'Mile High Club', 'Porn stache', 'Vibrator going off at work', 'Morning-after regret',
  'Fake orgasm', 'Sex swing', 'Nipple clamps', 'Leather daddy', 'Crotch sweat',
  'Getting caught on the Ring cam', 'Sexy Halloween costume', 'Wrong hole', 'Anal beads',
  'Cock ring', 'Strap-on', 'Orgy', 'Golden shower', 'Spanking', 'Gimp suit', 'Ball gag', 'Cuck',
  'Hall pass', 'Sex toy party', 'Penis pump', 'Micropenis', 'Feet pics for rent money', 'Sex robot',
  'Herpes', 'Crabs', 'Condom broke', 'Pull-out game', 'Sexting your mom by accident',
  'Walking in on your roommate', 'Dirty talk gone wrong', 'Sex in a tent',
  'Hickey on your forehead', 'Accidental FaceTime during sex', '69', 'Wet dream',
  'Sex on a trampoline', "Grandma's vibrator", 'Lube everywhere',
  'Your Tinder match is your cousin', 'Male stripper named Thunder',
  // Easier cards: plainer things to draw, for a quicker guess.
  'Condom', 'Boner', 'Boobs', 'Nipples', 'Naked', 'Porn star', 'Stripper', 'Strip club', 'Sex shop',
  'Handcuffs', 'Whip', 'Blindfold', 'Viagra', 'Pregnancy test', 'Sperm', 'Sperm bank',
  'Birth control', 'Kama Sutra', 'Doggy style', 'Missionary', 'Cowgirl', 'Spooning', 'Quickie',
  'Shower sex', 'Car sex', 'Phone sex', 'Masturbation', 'Blow-up doll', 'Nudist colony',
  'Peeping Tom', 'Flasher', 'Orgasm', 'Brothel', 'Sex ed class', 'Motorboating', 'Pubes', 'Bondage',
  'Sexy maid', 'Naked selfie', 'Dirty magazine',
];

export const WILD: readonly WildCard[] = [
  { name: 'Lefty Loosey', rule: 'Draw with your non-dominant hand.' },
  { name: 'Blind Artist', rule: 'Eyes closed for the whole turn. Your team can yell directions.' },
  { name: 'One-Line Wonder', rule: "Your finger can't leave the screen. One continuous line." },
  { name: 'Speed Round', rule: 'You get 30 seconds. No pressure. (Pressure.)', fx: 'speed' },
  { name: 'Steal!', rule: 'Both teams can guess. First correct shout takes the points.', fx: 'steal' },
  { name: 'Enemy Pick', rule: 'The other team picks your card from the Unhinged pile.', fx: 'enemyPick' },
  { name: 'Double Down', rule: 'Whatever you score this turn counts double.', fx: 'double' },
  { name: 'Upside Down', rule: 'Flip the iPad 180°. Draw it upside down.' },
  { name: 'Body Double', rule: 'A teammate may pose to help. No touching the iPad.' },
  { name: 'Relay', rule: 'Two teammates each draw for 10 seconds, then pass the iPad.' },
  { name: 'No Undo', rule: 'The undo button and eraser are banned. Live with it.' },
  { name: 'Hot Seat', rule: 'You choose the ONLY teammate allowed to guess.' },
  { name: 'Elbow Grease', rule: 'Draw with your elbow. Or your nose. Your call.' },
  { name: 'Truth or Dare', rule: 'Fail and the other team gives you a truth or a dare.', fx: 'truthOrDare' },
  { name: 'Traitor', rule: 'Draw for the OTHER team. Any points go to them.', fx: 'traitor' },
  { name: 'Dots Only', rule: 'Pointillism era. Dots only, no lines.' },
  { name: 'Sideways', rule: 'Rotate the iPad 90° and draw it sideways.' },
  { name: 'Hostage', rule: 'Steal one player from the other team for the next round.', fx: 'hostage' },
  { name: 'Two Artists', rule: 'You and a teammate draw at the same time. Chaos encouraged.' },
  { name: 'Encore', rule: 'Score this turn and you go again immediately.', fx: 'encore' },
  { name: "Dealer's Choice", rule: "Invent one rule for the other team's next turn.", fx: 'dealersChoice' },
  { name: 'Half Time', rule: 'You get half the usual time, but the card is worth one extra point.', fx: 'halfTime' },
  { name: 'Three Strikes', rule: "Your team gets three wrong guesses, then they're out." },
  { name: 'Etch A Sketch', rule: 'Horizontal and vertical lines only. No curves, no diagonals.' },
  { name: 'Interview', rule: 'The other team fires personal questions at you. Answer every one while you draw.' },
  { name: 'Compliments Only', rule: 'Compliment a different person in the room every five seconds while you draw.' },
];

/** The piles in the order they are offered, mildest first. */
export const TIER_ORDER: readonly Tier[] = ['regular', 'spicy', 'unhinged'];

export const TIERS: Record<Tier, { label: string; points: number; cards: readonly string[] }> = {
  regular: { label: 'Regular', points: 2, cards: REGULAR },
  spicy: { label: 'Spicy', points: 2, cards: SPICY },
  unhinged: { label: 'Unhinged', points: 3, cards: UNHINGED },
};
