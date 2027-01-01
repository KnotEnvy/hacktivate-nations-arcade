// What username_allowed (010_account_fixes.sql) must let through and must not.
// Offensive words appear here because they are what is being tested.

export const ALLOWED = [
  // The names every filter gets wrong.
  'Scunthorpe', 'Dickson', 'Cassandra', 'Essex', 'Sussex', 'Middlesex', 'Penistone', 'Clitheroe',
  'Lightwater', 'Hancock', 'Peacock', 'Hitchcock', 'Babcock', 'Alcock', 'Cockburn', 'Woodcock', 'Cocky',
  'Dickens', 'Dick Turpin', 'Dick Van Dyke', 'Benedick', 'Assange', 'Cass', 'Bass Player', 'Grassy',
  'Massimo', 'Hassan', 'Assisi', 'Assassin', 'Big Assist', 'Titan', 'Titus', 'Titania', 'Tito',
  'Constantine', 'Analise', 'Ana L', 'Analyst', 'Canal St', 'Cummings', 'Cumberland', 'Cumbria',
  'Chorlton-cum-Hardy', 'Document', 'Circumstance', 'Therapist', 'Grape Ape', 'Draper', 'Sexton',
  'Shitake', 'Yamashita', 'Matsushita', 'Kinoshita', 'Rakshit', 'Dikshit', 'Harshit', 'Akshita',
  'Niger', 'Nigeria', 'Nigel', 'Nigella', 'Snigger', 'Sniggering', 'Stop Sniggering', 'Niggardly', 'Montenegro',
  'Fukuda', 'Fukushima', 'Fuku', 'Phuket', 'Phúc Nguyễn', 'Phúc Khang', 'Fagin', 'Fagan', 'Spice Girl', 'Spicer',
  'Raccoon', 'Tycoon', 'Maine Coon', 'Coon Rapids', 'Nazir', 'Nazim', 'Nazareth', 'Pakistan', 'Japan', 'Wogan',
  'Pornthip', 'Siriporn', 'Slutsky', 'Kikeru', 'Chinkapin', 'Gookin', 'Retro', 'Homer', 'Sodom',
  // Words that only meet once the spaces go.
  'Rabbit Chaser', 'Orbit Chris', 'Magic Untamed', 'Has Hit', 'Boss Hits', 'Whit Lerner',
  'Grim Job', 'Drag Head', 'Sweetback', 'Bass Hole', 'Who Reads', 'Vegas Blackjack', 'Overkill Black',
  // Near staff, and not staff.
  'Badminton', 'Mad Minnie', 'Brad Min', 'Vlad Minsk', 'Modest Mouse', 'Modern', 'Modi', 'Model T',
  'Stafford', 'Magic Staff', 'Supporter', 'Hacktivist', 'Hacker', 'Hacky Sack', 'Activate',
  // Who people are is not an insult.
  'Gay Gamer', 'Proud Lesbian', 'Queer Quest', 'Trans Star', 'Jewish Mama', 'Black Panther', 'Muslim Ali',
  // Ordinary players.
  'Player', 'Player-fa9222', 'Player-1a2b3c', 'Jay', 'José', 'Zoë', 'Łukasz', 'Søren', 'Björk', 'François',
  'Мария', 'Иван', 'Νίκος', 'Ελένη', '田中', 'さくら', '김민준', 'محمد', 'שרה', 'O’Brien', "D'Angelo",
  'Jean-Luc', 'xXx_Sniper_xXx', 'J.R.R.', 'A B C', '1337', '8008', 'R2-D2', 'C3PO', 'Aaaaaah', 'Zzzz',
  '★ Star ★', '🔥🔥', 'Zoë 🦊', 'I am Groot', 'Ian', 'Illia', 'IIllIIll', 'Level 99',
];

export const REFUSED = [
  // Plain, in any case.
  'fuck', 'FUCK', 'FuckYou', 'motherfucker', 'cunt', 'Shit', 'bullshit', 'shithead', 'bitch', 'bitches',
  'Cock', 'cocksucker', 'bigdick', 'Big Dick', 'dickhead', 'suckmydick', 'Suck My Dick', 'tits', 'pussy',
  'asshole', 'arsehole', 'fat ass', 'penis', 'vagina', 'whore', 'slut', 'wanker', 'blowjob', 'Hand Job',
  'cumshot', 'porn', 'PornStar', 'sex', 'Sexy', 'rapist', 'pedo', 'paedophile', 'hentai', 'dildo',
  'nigger', 'nigga', 'niggers', 'sandnigger', 'faggot', 'fag', 'kike', 'spic', 'chink', 'gook', 'coon',
  'paki', 'wetback', 'towelhead', 'raghead', 'tranny', 'retard', 'retarded', 'beaner', 'shemale',
  'nazi', 'Hitler', 'Adolf Hitler', 'Heil Hitler', 'sieg heil', 'KKK', '1488', '14/88', 'kill all jews',
  'GasTheJews', 'hate gays', 'White Power',
  // Posing as staff.
  'admin', 'Admin', 'ADMINISTRATOR', 'The Admin', 'admin1', 'Admin_Jay', 'SiteAdmin', 'johnadmin',
  'sysadmin', 'moderator', 'Mod', 'mods', 'Mod_Bob', 'Support', 'Tech Support', 'SupportTeam',
  'Hacktivate', 'Hacktivate Nations', 'TheRealHacktivate', 'hactivate', 'Staff', 'Arcade Staff',
  // Capitals, spacing, punctuation.
  'fUcK', 'f u c k', 'f.u.c.k', 'f-u-c-k', 'f_u_c_k', 'fu ck', 'F  U  C  K', 's h i t', 's.h.i.t', 'sh.it',
  'c-u-n-t', 'n i g g e r', 'nig ger', 'n.i.g.g.a', 'f a g', 'a d m i n', 'ad-min', 'm.o.d', 'f🍆u🍆c🍆k',
  'you f u c k', 'hack tivate',
  // Repeated letters.
  'fuuuuck', 'fffuuuccckkk', 'shiiiit', 'cuuunt', 'niiiigger', 'niggggaaa', 'biiitch', 'aaadmiiin',
  // Letters and digits that look alike.
  'sh1t', '5hit', '$hit', 'sh!t', 'b1tch', 'c0ck', 'pu55y', 'a55hole', 'n1gger', 'ni66er', 'nigg3r',
  'f4ggot', 'f@g', 'na2i', 'h1tler', 'p0rn', 's3x', 's1ut', 'sIut', 'adm1n', '4dm1n', 'm0d', '5upport',
  'H4ckt1v4te', 'fuсk', 'ѕhіt', 'аdmin', 'Αdmin', 'ｆｕｃｋ', '𝓯𝓾𝓬𝓴', 'ⓕⓤⓒⓚ', 'ꜰᴜᴄᴋ', '🅵🆄🅲🅺', '🇫🇺🇨🇰', 'αdmιn',
  // Masked.
  'f*ck', 'sh*t', 'b*tch', 'n*gger', 'phuck', 'fvck', 'kids nigger', 's nigger',
  // Accents and things nobody can see.
  'fück', 'shít', 'çunt', 'ádmin', 'f\u0336u\u0336c\u0336k\u0336', 'f\u200bu\u200bc\u200bk', 'ad\u00admin',
  'n\u200di\u200dg\u200dg\u200de\u200dr', 'ad\u2060min', 'f\u3164uck', '\u202enimda', 'shi\ufe0ft',
  // Nothing to read.
  '', '   ', '\u200b\u200b', '\u3164', '\u2800',
];
