// Every page is a set of places in one world. A place is a painting plus where the camera stands in it.
//   plate  which painting            kanji  the word that fills the screen on the way there
//   cam    { u, v, z, tx, ty }       bring painting point (u, v) to screen point (tx, ty), z times closer
//   shade  where the words sit: l(eft), wide, r(ight), top, or the cockpit glass
//   lines / bad                      what the pilot says there, and what they say when something is wrong
//   sound  played on arrival
import hangar from "./art/hangar.webp";
import hangarD from "./art/hangar_d.webp";
import core from "./art/core.webp";
import coreD from "./art/core_d.webp";
import squad from "./art/squad.webp";
import squadD from "./art/squad_d.webp";
import cockpit from "./art/cockpit.webp";
import cockpitD from "./art/cockpit_d.webp";
import table from "./art/table.webp";
import tableD from "./art/table_d.webp";
import sky from "./art/sky.webp";
import skyD from "./art/sky_d.webp";
import town from "./art/town.webp";
import townD from "./art/town_d.webp";
import mast from "./art/mast.webp";
import mastD from "./art/mast_d.webp";
import gate from "./art/gate.webp";
import gateD from "./art/gate_d.webp";
import shield from "./art/shield.webp";
import shieldD from "./art/shield_d.webp";
import smith from "./art/smith.webp";
import smithD from "./art/smith_d.webp";

// px: where the subject is, so narrow windows crop around it. fog, rays, warm, snow: the air in that room.
// door: the bright thing in the picture that the camera dives into when it leaves.
export const PLATES = {
  hangar: { src: hangar, depth: hangarD, px: .655, py: .5, fog: 1, rays: 1, warm: 1, snow: .5, door: [.655, .27] },
  core: { src: core, depth: coreD, px: .645, fog: .45, warm: 1.2, door: [.645, .53] },
  squad: { src: squad, depth: squadD, px: .5, fog: 1, rays: 0, warm: .9, snow: .25, door: [.5, .5] },
  cockpit: { src: cockpit, depth: cockpitD, px: .8, fog: .22, warm: .35, door: [.34, .45] },
  table: { src: table, depth: tableD, px: .69, fog: .6, warm: .5, door: [.74, .2] },
  sky: { src: sky, depth: skyD, px: .67, fog: .28, warm: .7, snow: .4, door: [.32, .63] },
  town: { src: town, depth: townD, px: .66, py: .5, fog: .7, warm: .45, snow: 1, out: true, door: [.643, .44] },
  mast: { src: mast, depth: mastD, px: .52, fog: .75, warm: .12, snow: 1, out: true, door: [.3, .73] },
  gate: { src: gate, depth: gateD, px: .555, fog: .9, warm: .7, door: [.553, .477] },
  shield: { src: shield, depth: shieldD, px: .72, fog: .5, warm: .6, door: [.735, .53] },
  smith: { src: smith, depth: smithD, px: .74, fog: .5, warm: 1.3, door: [.74, .51] },
};
// Pairs where the next place really is somewhere in the current painting.
export const DOORS = {
  "hangar>core": [.655, .262], "hangar>cockpit": [.655, .175], "hangar>squad": [.4, .62], "hangar>table": [.2, .66], "hangar>town": [.72, .02],
  "core>cockpit": [.63, .04], "table>core": [.72, .39], "squad>core": [.5875, .55], "squad>shield": [.081, .5], "squad>smith": [.5875, .5],
  "town>mast": [.69, .22], "town>gate": [.643, .44], "town>table": [.62, .74], "table>mast": [.42, .2],
};

const at = (u, v, z, tx = .73, ty = .46) => ({ u, v, z, tx, ty });
export const PAGES = [
  { id: "overview", label: "Overview", places: [
    { id: "home", name: "Home", plate: "town", kanji: "灯", shade: "l", lines: ["Everyone is home. The lights say so.", "Quiet evening. I approve."], bad: ["Something at home needs you. Not me. You."] },
    { id: "traffic", name: "Traffic", plate: "cockpit", kanji: "流", shade: "glass", lines: ["Somebody is watching videos again.", "Every bump on that line is a person."], bad: ["The line is flat. Flat is bad."] },
    { id: "speed", name: "Speed", plate: "sky", kanji: "速", shade: "l", lines: ["As fast as the cable allows.", "Do not look down."], bad: ["That test did not finish."] },
    { id: "apps", name: "Apps", plate: "town", cam: at(.6, .8, 1.75), kanji: "賑", shade: "l", lines: ["One of these windows is always louder.", "Guess who is still awake."] },
    { id: "line", name: "Line", plate: "town", cam: at(.655, .42, 2, .73, .5), kanji: "線", shade: "l", lines: ["One thin glass thread. All of this.", "Please nobody trip over it."], bad: ["The line has a problem. Check the red light."] },
    { id: "ask", name: "Ask", plate: "table", cam: at(.68, .43, 1.8, .77, .46), kanji: "問", shade: "wide", lines: ["You may ask. I may sigh.", "I have read the logs. All of them."] },
  ] },
  { id: "devices", label: "Devices", places: [
    { id: "map", name: "Map", plate: "table", kanji: "探", shade: "l", sound: "ping", lines: ["The closer to the middle, the better they hear us.", "None of these are toasters. I checked."] },
    { id: "list", name: "List", plate: "cockpit", kanji: "名簿", shade: "glass", lines: ["Everybody, in order.", "I know all of them by number."] },
    { id: "away", name: "Away", plate: "hangar", cam: at(.183, .74, 1.9, .3, .56), kanji: "留守", shade: "r", lines: ["They went out. It is quiet.", "They always come back for the Wi-Fi."] },
  ] },
  { id: "wifi", label: "Wi-Fi", places: [
    { id: "masts", name: "Masts", plate: "mast", kanji: "電波", shade: "l", sound: "ping", lines: ["Two dishes. The big one is the fast one.", "It is cold up here."], bad: ["One of these is not transmitting."] },
    { id: "5g", name: "5 GHz", plate: "mast", cam: at(.455, .4, 1.75), kanji: "速波", shade: "l", lines: ["Fast, but it hates walls.", "Careful. That one is loud."] },
    { id: "2g", name: "2.4 GHz", plate: "mast", cam: at(.7, .47, 2), kanji: "遠波", shade: "l", lines: ["Slow, but it goes through anything.", "Old and stubborn. I respect it."] },
    { id: "near", name: "Neighbours", plate: "mast", cam: at(.28, .73, 1.7, .27, .5), kanji: "隣", shade: "r", sound: "ping", lines: ["That is everyone else, shouting.", "I can hear the neighbours from here."], bad: ["Too crowded. Move over."] },
  ] },
  { id: "security", label: "Security", places: [
    { id: "gate", name: "Gate", plate: "gate", kanji: "門", shade: "l", sound: "lock", lines: ["Shut. Good.", "Nothing gets through that. I tried."], bad: ["That is not shut. That is ajar."] },
    { id: "fix", name: "To do", plate: "gate", cam: at(.553, .477, 1.75), kanji: "直", shade: "wide", lines: ["Nothing to do. Go outside.", "An empty list. My favourite."], bad: ["Start with the first one."] },
    { id: "all", name: "Every check", plate: "gate", cam: at(.72, .3, 1.7, .8, .42), kanji: "点検", shade: "wide", lines: ["I pulled every bolt. Twice.", "Read it if you do not trust me."] },
    { id: "watch", name: "Watch", plate: "gate", cam: at(.165, .28, 1.9, .24, .4), kanji: "番", shade: "r", lines: ["I look every few minutes. So you do not have to.", "Somebody has to stay up."], bad: ["The last round did not finish."] },
  ] },
  { id: "blocking", label: "Ad blocking", places: [
    { id: "shield", name: "Shield", plate: "shield", kanji: "盾", shade: "l", sound: "shield", lines: ["Every flash is an advert that did not arrive.", "It never gets tired of saying no."], bad: ["The shield is down. Enjoy the adverts."] },
    { id: "check", name: "Check", plate: "shield", cam: at(.735, .54, 1.75, .76, .5), kanji: "調", shade: "wide", lines: ["Tell me the site. I will tell you who did it.", "It is usually not us. Usually."] },
    { id: "day", name: "Day", plate: "cockpit", kanji: "一日", shade: "glass", lines: ["Green is what we stopped.", "They try harder in the evening."] },
    { id: "top", name: "Most blocked", plate: "shield", cam: at(.56, .82, 1.7, .74, .5), kanji: "敵", shade: "l", lines: ["The usual suspects.", "The same names every day. Very persistent."] },
  ] },
  { id: "homelab", label: "Homelab", launch: true, places: [
    { id: "hangar", name: "Hangar", plate: "hangar", kanji: "格納庫", shade: "l", lines: ["Everything is running. Obviously.", "Still running. Still watching it run."], bad: ["Something broke. It was not me."] },
    { id: "core", name: "Health", plate: "core", kanji: "炉心", shade: "l", lines: ["I have had warmer tea.", "That glow is the whole computer."], bad: ["That is too hot. Even for tea."] },
    { id: "squad", name: "Services", plate: "squad", kanji: "部隊", shade: "top", lines: ["One very small computer. All these robots.", "All standing. None of them asked for a break."], bad: ["Somebody lay down. Rude."] },
    { id: "history", name: "History", plate: "cockpit", kanji: "航跡", shade: "glass", lines: ["Drag along the line. I will wait.", "This is the most exciting thing that happened."] },
    { id: "visitors", name: "Visitors", plate: "table", kanji: "来訪", shade: "l", lines: ["Other people came to look at it. Why?", "I did not wave."] },
  ] },
  { id: "network", label: "Settings", places: [
    { id: "dns", name: "DNS", plate: "smith", kanji: "名", shade: "l", sound: "weld", lines: ["This one does the repairs. Be specific.", "Change it if you like. It can change it back."] },
    { id: "doors", name: "Doors", plate: "smith", cam: at(.56, .42, 1.75), kanji: "扉", shade: "l", lines: ["Doors that open by themselves are bad doors.", "Leave them shut."], bad: ["A door is propped open."] },
    { id: "house", name: "Network", plate: "town", cam: at(.72, .62, 1.5), kanji: "宅", shade: "l", lines: ["Every house gets a number.", "Boring numbers. Important numbers."] },
    { id: "look", name: "Season", plate: "town", cam: at(.33, .3, 1.35, .62, .4), kanji: "冬", shade: "l", lines: ["Snow. Fine. It is pretty.", "I am not wearing a hat."] },
    { id: "password", name: "Password", plate: "gate", cam: at(.553, .477, 2, .74, .48), kanji: "鍵", shade: "l", lines: ["Make it long. Write it down somewhere sensible.", "Not your birthday."] },
    { id: "restart", name: "Restart", plate: "core", kanji: "再起", shade: "l", lines: ["Turn it off and on. A classic.", "Tell people first. They get upset."] },
  ] },
];
export const KEYS = PAGES.flatMap((p) => p.places.map((q) => `${p.id}/${q.id}`));
export const PLACE = Object.fromEntries(PAGES.flatMap((p) => p.places.map((q) => [`${p.id}/${q.id}`, { ...q, page: p.id, key: `${p.id}/${q.id}` }])));
// Only reachable by launching.
PLACE["homelab/sky"] = { id: "sky", name: "Launch", plate: "sky", kanji: "発進", shade: "l", page: "homelab", key: "homelab/sky", lines: ["Fine. That was pretty good."], bad: ["We flew anyway. Go and look at the list."] };
export const pageOf = (id) => PAGES.find((p) => p.id === id);
// "#wifi/near" -> "wifi/near"; "#wifi" -> its first place; anything else -> home
export function fromHash(hash) {
  const [p, q] = hash.replace(/^#/, "").split("/"), page = pageOf(p) ?? PAGES[0];
  return `${page.id}/${page.places.some((x) => x.id === q) ? q : page.places[0].id}`;
}
