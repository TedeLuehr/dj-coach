// Starter playlists. Tempo checked on Beatport and Deezer, December 2026.
// Songs are ordered by tempo, so neighbours always mix easily.

const song = (bpm, length, title, artist, id) => ({ bpm, length, title, artist, url: `https://open.spotify.com/track/${id}` });

export const PLAYLISTS = [
  {
    id: "house", name: "House zum Anfangen", menu: "House",
    about: "Gerader Beat, klare Blöcke. Damit fangt ihr an.",
    pair: ["Losing It", "Ferrari", "Beide 125 BPM. Gut für den langen Übergang.", "full"],
    songs: [
      song(122, "6:55", "Cola (Club Mix)", "CamelPhat, Elderbrook", "4VNlKYBs79XVz6W8cHeS2B"),
      song(123, "3:54", "Take It", "Dom Dolla", "14fIlfcmFPlj4V2IazeJ25"),
      song(124, "2:32", "Piece Of Your Heart", "Meduza, Goodboys", "1DFD5Fotzgn6yYXkYsKiGs"),
      song(125, "4:08", "Losing It", "Fisher", "6ho0GyrWZN3mhi9zVRW7xi"),
      song(125, "3:06", "Ferrari", "James Hype, Miggy Dela Rosa", "4zN21mbAuaD0WqtmaTZZeP"),
      song(125, "3:30", "Turn off the Lights", "Chris Lake, Alexis Roberts", "42CMeHqi0S8sbKvrzLyixS"),
      song(126, "3:02", "Atmosphere", "Fisher, Kita Alexander", "4Ew5aRQFXBc8Emillbxhw2"),
      song(128, "5:30", "Rhyme Dust (Extended)", "MK, Dom Dolla", "1Aear2ZAGLvWWaPSuuGSNN"),
    ],
  },
  {
    id: "party", name: "Party, die jeder kennt", menu: "Party",
    about: "Bekannte Dance-Hits zum Mitsingen. Viele sind kurz, also früh mit dem Übergang anfangen.",
    pair: ["One Kiss (with Dua Lipa)", "Lose Control", "Beide 124 BPM. Gut für den harten Schnitt.", "cut"],
    songs: [
      song(118, "2:37", "Ride It", "Regard", "2tnVG71enUj33Ic2nFN6kZ"),
      song(118, "5:06", "Ain't Nobody (Extended Mix)", "Felix Jaehn, Jasmine Thompson", "6kOFGxdsjQaRdI6Elv96uQ"),
      song(122, "3:14", "Hear Me Now", "Alok, Zeeba, Bruno Martini", "39cmB3ZoTOLwOTq7tMNqKa"),
      song(122, "3:46", "Breaking Me (Extended)", "Topic, A7S", "6gaq3tQRhGbeZulifdit9Y"),
      song(123, "3:39", "Sugar", "Robin Schulz, Francesco Yates", "5tf1VVWniHgryyumXyJM7w"),
      song(123, "4:04", "Head & Heart (Extended Mix)", "Joel Corry, MNEK", "3jlolDfSyHOABduTC1HHi0"),
      song(124, "3:34", "One Kiss (with Dua Lipa)", "Calvin Harris, Dua Lipa", "7ef4DlsgrMEH11cDZd32M6"),
      song(124, "2:48", "Lose Control", "Meduza, Becky Hill, Goodboys", "7CHi4DtfK4heMlQaudCuHK"),
    ],
  },
  {
    id: "melodic", name: "Melodisch und ruhig", menu: "Melodisch",
    about: "Lange Songs, die sich langsam aufbauen. Da habt ihr viel Zeit für den Übergang.",
    pair: ["Upperground", "Panic Room (Club Mix)", "Beide 123 BPM und rund 7 Minuten lang. Zeit genug für den EQ in drei Stufen.", "eq3"],
    songs: [
      song(122, "3:56", "Aria", "Argy, Omnya", "1o2WYr42HrIoR38WhMy4p6"),
      song(123, "6:45", "Upperground", "ARTBAT", "3xB5R4OXWX3FaLw47jXe5d"),
      song(123, "7:05", "Panic Room (Club Mix)", "Au/Ra, CamelPhat", "1rlNpTZ4vEU69lBnC4z7Kt"),
      song(123, "4:45", "Marea (we've lost dancing)", "Fred again.., The Blessed Madonna", "1t0Jmqg1pKVBbxjQFZebeR"),
      song(124, "5:13", "Beyond Beliefs", "Ben Böhmer", "58ney0bG2Vwecj8QzNGRkV"),
      song(125, "6:15", "Breathe (Dark Matter Edit)", "CamelPhat, Cristoph, Jem Cooke", "2ts4aOzrLbo8VmVIV6yz18"),
      song(125, "6:52", "Brightest Lights", "Lane 8, POLIÇA", "49jWS1fz7QZQa4mBIqB0mu"),
      song(125, "4:53", "Grey", "Kölsch", "1tNxprI7wf87blRuXUyEvC"),
    ],
  },
];

const seconds = (length) => length.split(":").reduce((sum, part) => sum * 60 + Number(part), 0);

// Which exercise fits between two neighbouring songs. Long versions leave room
// for a long blend, short radio edits need something quick.
export function bridge(from, to, [first, second, , exercise] = []) {
  if (from.title === first && to.title === second) return exercise;
  if (to.bpm - from.bpm > 2) return "echo"; // tempo gap: nothing should overlap
  const shorter = Math.min(seconds(from.length), seconds(to.length));
  if (shorter >= 285) return "eq3";
  if (shorter >= 235) return "full";
  if (shorter >= 200) return "blend";
  if (shorter < 180) return "cut";
  return to.bpm === from.bpm ? "filter" : "tease";
}
