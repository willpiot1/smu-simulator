// Each choice has an up-front cost, an outcome, and a short memory for the weekbook.
// Keep these data-only so a saved week can be reconstructed without a clock or a DOM.
export const FRIENDS = {
  study: { name: 'Jules', focus: 'Study', color: '#82d6ff', shirt: '#354ca1', hairStyle: 'bun', skin: '#c68b62', hair: '#4a3020' },
  social: { name: 'Cam', focus: 'Community', color: '#ffabb7', shirt: '#c8102e', hairStyle: 'buzz', skin: '#6b4129', hair: '#1e1712' },
  spirit: { name: 'Izzy', focus: 'Spirit', color: '#ffcf72', shirt: '#f4f4f0', hairStyle: 'long', skin: '#e5b590', hair: '#8a5a33' },
};
export const TRACKS = Object.keys(FRIENDS);

// Local metres. Each rendezvous is checked against the built world's colliders before use.
export const SPOTS = {
  quad: ['Main Quad', -13, 162],
  hall: ['Dallas Hall', -16, 63],
  library: ['Fondren Library', 58, 115],
  union: ['Hughes-Trigg', 136, 248],
  cox: ['Cox Business Quad', 54, 352],
  museum: ['Meadows Museum', 36, 820],
  arts: ['Owens Arts Center', -66, 477],
  commons: ['Armstrong Commons', 343, 738],
  flag: ['The Flagpole', -15, 251],
  moody: ['Moody Coliseum', 315, 551],
  boulevard: ['The Boulevard', -23, 372],
  ford: ['Ford Stadium', 180, 836],
  rec: ['Dedman Center', 317, 650],
};

const choice = (label, effect, memory) => ({ label, effect, memory });
const event = (id, place, title, prompt, ...choices) => ({ id, place, title, prompt, choices });

export const DECKS = {
  study: [
    event('archives', 'library', 'Margins of history', 'Jules found a century-old Hilltop photo in a folder of receipts. What goes in the exhibit?',
      choice('Trace the original camera angle', { energy: -2, study: 4 }, 'You matched a window on Dallas Hall to the old negative.'),
      choice('Interview a returning alum', { energy: -1, study: 2, social: 2 }, 'A penciled name on the back finally has a voice.')),
    event('pitch', 'cox', 'Pitch in a minute', 'A Cox team needs a last-minute stand-in. Their late-night taco cart has a line around the block and no budget.',
      choice('Build a break-even model', { energy: -2, study: 3, cash: 6 }, 'The team paid you in actual dollars instead of tacos.'),
      choice('Run a tasting panel', { cash: -5, social: 2, study: 2, energy: 1 }, 'The salsa vote went to a runoff.')),
    event('portrait', 'museum', 'A closer look', 'Jules bets you can remember a whole painting after looking at it for one minute.',
      choice('Sketch it from memory', { energy: -1, study: 3 }, 'You got every fold of the coat and forgot the dog.'),
      choice('Swap audio guides', { study: 1, social: 1, energy: 1 }, 'You heard the same portrait from two very different angles.')),
    event('office', 'hall', 'One last question', 'Office hours just ended, but your professor is walking down the steps with a minute to spare.',
      choice('Defend your counterexample', { study: 4, energy: -2 }, 'Your counterexample made it onto the next problem set.'),
      choice('Ask about a paid reading job', { cash: 10, study: 1, energy: -1 }, 'The department needs another set of eyes on the proofs.')),
    event('sound', 'arts', 'The missing sound', 'A student film needs an unmistakably SMU sound for the opening shot.',
      choice('Record shoes on the colonnade', { energy: -1, study: 2, spirit: 2 }, 'The footsteps landed exactly on the first cut.'),
      choice('Mix the track in the studio', { energy: -2, study: 3, cash: 8 }, 'Your name rolls by in the closing credits.')),
    event('tutor', 'library', 'The study table', 'Three students have three different answers to the same stats question.',
      choice('Lead a whiteboard session', { energy: -2, study: 3, social: 2 }, 'The quietest person in the group spotted the rounding error.'),
      choice('Trade notes over coffee', { cash: -4, study: 2, energy: 2 }, 'Jules sketched the entire proof on a coffee sleeve.')),
  ],
  social: [
    event('mixer', 'quad', 'Meet on the Quad', '“We’re one person short for the team photo,” Cam calls. “You in?”',
      choice('Jump in and meet the crew', { social: 3, spirit: 1, energy: -1 }, 'Cam saved you a spot in the group chat.'),
      choice('Take the photos for the club', { cash: 8, social: 1, study: 1 }, 'Your photo is already on the club flyer.')),
    event('breakfast', 'union', 'Breakfast club', 'The brunch line wraps around Hughes-Trigg. Cam waves you toward the last empty booth.',
      choice('Split a breakfast platter', { energy: 3, cash: -6, social: 2 }, 'You stayed until the lunch crowd arrived.'),
      choice('Cover a shift at the counter', { cash: 14, energy: -2, social: 2 }, 'You now know half the Quad by coffee order.')),
    event('swap', 'commons', 'Commons swap', 'The courtyard is full of furniture, old books and exactly one working lamp.',
      choice('Organize a textbook exchange', { social: 3, study: 1, energy: -1 }, 'Two first-years walked away with a full set of books.'),
      choice('Sell your extra desk chair', { cash: 9, social: 1 }, 'Cam found the chair a new home two doors down.')),
    event('mic', 'union', 'Open mic', 'Someone left a guitar on stage. Cam has lyrics on the back of a receipt.',
      choice('Play the first three chords', { social: 4, spirit: 1, energy: -2 }, 'By the chorus the entire room was singing.'),
      choice('Run the soundboard', { social: 1, study: 2, cash: 5, energy: -1 }, 'You caught the feedback before it caught the room.')),
    event('blanket', 'quad', 'A patch of shade', 'A blanket, a free hour, and a stack of postcards addressed to friends back home.',
      choice('Write and unwind', { energy: 2, social: 1 }, 'You finally wrote the postcard you meant to send in August.'),
      choice('Order pizza for the lawn', { social: 4, energy: 2, cash: -10 }, 'Cam drew a treasure map to help the driver find you.')),
    event('scavenger', 'flag', 'Flagpole rendezvous', 'The orientation crew lost its map. Cam needs a guide who can tell the two Fondrens apart.',
      choice('Lead the long campus walk', { energy: -2, cash: 8, social: 3 }, 'Everyone made it to the right building before the bell.'),
      choice('Make a pocket map', { energy: -1, study: 2, social: 2 }, 'Your hand-drawn shortcut is making the rounds.')),
  ],
  spirit: [
    event('bleachers', 'moody', 'The student section', 'Izzy has a stack of red and blue cards. The whole section has to flip on the same beat.',
      choice('Call the count', { energy: -1, spirit: 3, social: 1 }, 'A giant moving M swept across the stands.'),
      choice('Take a paid setup shift', { energy: -2, cash: 12, spirit: 2 }, 'You left a card on every seat.')),
    event('relay', 'rec', 'Relay tryouts', 'A club relay team is short one runner. Izzy holds out the baton.',
      choice('Run the anchor leg', { spirit: 5, energy: -3 }, 'You caught the leader just before the tape.'),
      choice('Time splits for the team', { spirit: 2, study: 1 }, 'A new order shaved a second off the handoff.')),
    event('drums', 'boulevard', 'Find the downbeat', 'The drumline is working on a new entrance. Izzy can’t decide which cadence carries farther.',
      choice('March the whole route', { spirit: 4, energy: -2 }, 'The last roll echoed all the way to the flagpole.'),
      choice('Poll the crowd', { spirit: 2, social: 2, energy: -1 }, 'The syncopated version won by a landslide.')),
    event('grounds', 'ford', 'On the fifty', 'The field crew put down the numbers. Izzy spotted a crooked zero.',
      choice('Help repaint the line', { energy: -2, spirit: 2, cash: 12 }, 'You earned a paycheck and a green streak on your shoes.'),
      choice('Plot a new stencil', { energy: -1, study: 2, spirit: 2 }, 'Every zero is now perfectly round.')),
    event('pickup', 'rec', 'First to eleven', 'The pickup game is tied. Two new players are waiting on the sideline.',
      choice('Rotate everyone in', { energy: -1, social: 3, spirit: 1 }, 'The rookie hit the winning shot off the glass.'),
      choice('Play a rematch', { energy: -2, spirit: 4 }, 'This time the last shot was yours.')),
    event('pennant', 'boulevard', 'Banner day', 'Izzy unrolls a blank banner long enough to stretch across three tents.',
      choice('Order a custom print', { cash: -8, spirit: 4, energy: 1 }, 'The red ink catches the light from across the lawn.'),
      choice('Host a paint party', { energy: -2, spirit: 3, social: 2 }, 'Everyone signed the back in tiny white letters.')),
  ],
};

// Invitations stay on the schedule until accepted. An earlier choice changes the final scene.
export const STORIES = {
  study: [
    event('research', 'library', 'The research grant', 'Jules wants to study how students cross the Hilltop. Pick a method for the final presentation.',
      choice('Map the footpaths', { study: 5, energy: -2 }, 'You and Jules charted the busiest paths between classes.'),
      choice('Record student interviews', { study: 2, social: 4, energy: -2 }, 'You gathered stories from every corner of the Quad.')),
    event('symposium', 'hall', 'Under the dome', 'Jules saved you the last speaking slot at the symposium.',
      choice('Give the keynote', { study: 7, energy: -3 }, 'The faculty asked for a copy of your talk.'),
      choice('Share the stage with Jules', { study: 4, social: 3, energy: -1 }, 'Your joint talk won the audience vote.')),
  ],
  social: [
    event('organize', 'commons', 'Keys to the courtyard', 'Cam offers a co-chair spot on the Commons committee. What should the courtyard become?',
      choice('Plan an outdoor cinema', { cash: -6, social: 6 }, 'Cam borrowed a projector and a very long extension cord.'),
      choice('Build a swap library', { social: 3, study: 3, energy: -2 }, 'By sunset every shelf had a handwritten recommendation.')),
    event('festival', 'union', 'A packed house', 'The Commons project has outgrown the courtyard. Cam hands you the keys to Hughes-Trigg.',
      choice('Keep it free for everyone', { social: 7, energy: -2 }, 'Every single chair was taken before the doors officially opened.'),
      choice('Run a benefit for next year', { social: 4, cash: 16, energy: -2 }, 'The next class has a head start, and you earned an organizer stipend.')),
  ],
  spirit: [
    event('crew', 'moody', 'Join the crew', 'Izzy wants you on the sideline team. What will you bring to the stadium?',
      choice('Write a new chant', { spirit: 5, social: 1, energy: -2 }, 'Your chant starts quietly and ends three sections over.'),
      choice('Design a field formation', { spirit: 3, study: 3, energy: -1 }, 'The plan looks like a puzzle until the last person moves.')),
    event('halftime', 'ford', 'Halftime on the Hilltop', 'The clock hits zero. Izzy gives you the signal from the opposite sideline.',
      choice('Lead the entire stadium', { spirit: 8, energy: -3 }, 'The roar shook the press box.'),
      choice('Pass the lead to a first-year', { spirit: 4, social: 4, energy: -1 }, 'You started a tradition that will outlast your time here.')),
  ],
};

export const CALLBACKS = {
  study: ['Reveal a live map of shortcuts', 'Play the voices of the Quad'],
  social: ['Premiere the courtyard film', 'Open a campus-wide book exchange'],
  spirit: ['Start your chant from midfield', 'Unveil the human Mustang formation'],
};

export const SPECIALS = {
  game: event('tailgate', 'boulevard', 'Boulevarding', 'The band is approaching and Izzy’s tent has no food left. Kickoff is close.',
    choice('Buy a tray of tacos', { cash: -8, energy: 2, spirit: 4 }, 'Even the drum major stopped for a taco.'),
    choice('Borrow the next grill', { energy: -2, spirit: 3, social: 3 }, 'Two tents became one giant tailgate.')),
  lights: event('lights', 'quad', 'Candle crew', 'Cam has a cart of paper lanterns for the Celebration of Lights.',
    choice('Line the walk to Dallas Hall', { energy: -2, social: 4, spirit: 2 }, 'A ribbon of warm light leads up the steps.'),
    choice('Warm up with the carolers', { energy: 2, social: 2 }, 'You found the harmony by the last verse.')),
  rain: event('rain', 'library', 'Caught in the rain', 'Jules shakes a dripping backpack. The field notes need saving.',
    choice('Digitize every page', { energy: -2, study: 4, cash: 6 }, 'Every last waterlogged page is backed up.'),
    choice('Share a dry table', { study: 1, social: 2, energy: 1 }, 'The notes dried out under a stack of dictionaries.')),
};
