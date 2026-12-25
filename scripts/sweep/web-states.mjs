// Layout-sweep states of the web version: room links and the phone-browser hints.
// Run the dev server with VITE_PUBLIC_URL set to see the menu's share button too.
const nav = 'window.__shpyhun.nav';
const store = 'window.__shpyhun.store';
const CODE = 'A7K3M';

/** As when a room link is opened over the running app. */
const link = (hash, before = '') => async (p) => {
  // The rooms of the online states are stand-ins (see `preview.ts`): the link has to meet the real screen.
  await p.evaluate(`(async()=>{for(const g of ['spy','mafia','bunker']){const m=await import('/src/games/'+g+'/screens/OnlineLazy.tsx').catch(()=>null);if(m?.onlinePreview)m.onlinePreview.value=null}
    const s=${store};s.endGame();const n=${nav};n.resetTo({name:'menu'});${before}})()`);
  await p.waitForTimeout(100);
  await p.evaluate((h) => (location.hash = h), hash);
  await p.waitForTimeout(700);
};
const ua = (value) => `Object.defineProperty(navigator,'userAgent',{configurable:true,value:${JSON.stringify(value)}})`;
const IPHONE = ua('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1');
const ANDROID = ua('Mozilla/5.0 (Linux; Android 16) Chrome/143.0 Mobile');
const realUa = async (p) => p.evaluate('delete navigator.userAgent');

export function addWeb(STATES) {
  STATES.push(
    { id: 'web-join', go: link(`r=${CODE}&g=spy`) },
    { id: 'web-join-mafia', go: link(`r=${CODE}&g=mafia`) },
    { id: 'web-join-bunker', go: link(`r=${CODE}&g=bunker`) },
    { id: 'web-join-android', go: async (p) => (await p.evaluate(ANDROID), link(`r=${CODE}&g=mafia`)(p)), after: realUa },
    { id: 'web-join-old', go: link('r=482109375512&g=bunker') },
    { id: 'web-join-damaged', go: link('r=123&g=spy') },
    { id: 'web-bad', go: link(`r=${CODE}&g=chess`), after: async (p) => p.locator('.notice__close').click() },
    { id: 'web-ask', go: link(`r=${CODE}&g=bunker`, `s.startGame();n.navigate({name:'spy/game'})`), after: async (p) => p.evaluate(`(async()=>{const s=${store};(await import('/src/core/state/join.ts')).joinAsk.value=null;s.endGame()})()`) },
    {
      id: 'web-ask-room',
      go: async (p) => p.evaluate(`(async()=>{const n=${nav};n.resetTo({name:'menu'});const j=await import('/src/core/state/join.ts');j.joinAsk.value={title:'bunker.title',room:'A7K3M',join(){},stay(){}}})()`),
      after: async (p) => p.evaluate(`(async()=>{(await import('/src/core/state/join.ts')).joinAsk.value=null})()`),
    },
    ...[['ios', IPHONE], ['android', ANDROID]].map(([id, set]) => ({
      id: `web-settings-${id}`,
      go: async (p) => {
        await p.evaluate(`(async()=>{${set};const n=${nav};n.resetTo({name:'menu'});n.navigate({name:'settings'})})()`);
      },
      after: realUa,
    })),
    {
      id: 'web-library-ios',
      go: async (p) => p.evaluate(`(async()=>{${IPHONE};const s=${store};s.createModule({name:'Дача',description:'',locations:['Город','Баня','Гамак']});const n=${nav};n.resetTo({name:'menu'});n.navigate({name:'spy/library'})})()`),
      after: realUa,
    },
  );
}
