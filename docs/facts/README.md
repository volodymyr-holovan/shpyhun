# The facts of «Брехалище»

One file for a category in `uk/`, one fact in a line. The app gets only the first four fields (`npm run facts` writes them to `src/games/fibs/content/uk/`); the source and the proof stay here, so that anybody can check any fact again.

```
the fact with ___ | the answer | other ways to say the answer; … | lie; lie; lie; lie | source | proof | who was surprised
```

| Field | What it is |
|---|---|
| fact | One or two short sentences with one `___`, 25–150 letters, best 60–120. No full stop at the end |
| answer | Up to 32 letters, one to four words, in exactly the form the sentence needs, with a small letter unless it is a name |
| other ways | Everything a player who knows it might type: synonyms, singular and plural, other cases, digits and words, the original spelling. The app then says «занадто схоже на правду» and asks for another lie. Only words that really give the answer away |
| lies | Four made-up answers for a small table, up to 32 letters each |
| source | `en:Article title` of any Wikipedia (`uk:`, `de:`, `simple:` …) or an address of a newspaper, museum, journal, Guinness World Records … |
| proof | Two to four words **in the language of the source** that stand near each other in the sentence that says it, separated by `;` |
| who was surprised | Where people wondered at it: a newspaper's name, `Ig Nobel 2012`, `DYK` (Wikipedia's «Did you know»), `Guinness`, `Atlas Obscura`, a forum. Honestly: only what was really seen. Otherwise `—` |

`node scripts/facts-check.mjs animals` checks the form, opens the source and prints the passage where the words of the proof meet. The words being there is not enough: **read the passage and ask whether it says the same as the line.**

## What makes a good fact

> Розлад, через який незряча людина впевнена, що бачить, називається ___ → синдром Антона

> 2014 року кандидатом у президенти України висунули чоловіка на ім’я ___ → Дарт Вейдер

> Японець замовив костюм за два мільйони єн, щоб мати вигляд ___ → пса породи колі

1. **True.** The source says it, and says it as a fact. Not «reportedly», «legend has it», «some claim»; not a myth that has been refuted (look for that, too: many famous «facts» are). Nothing is added in the retelling: no country, year, sex or number that the source has not got. No opinions, no «the best», no «the most famous».
2. **Hard to believe, and hard to guess.** A clever adult does not know the answer and cannot work it out. If the first thing that comes to mind is right, it is a bad fact. What everybody has read a hundred times (a wombat's cubes, the war on emus) at most three times in a file. Now and then, very seldom, something so plain that nobody believes it.
3. **The blank invites lies.** Many quite different answers would fit, and funny ones. Best: a thing, an animal, a job, an action, a reason, a nickname, a title. Not a year, not a surname nobody knows, not a village. A number only when its size is the wonder: at most six in a file.
4. **The sentence takes any lie.** The words around the blank do not give away gender, number or the first letter. The blank stands at the end or near it.
5. **The four lies are as good as the truth**: the same kind of thing, the same length and tone, believable, different from each other. Not one of them happens to be true. The truth must not be the odd one out: neither the longest, nor the only serious one, nor the only silly one.
6. **Told as one tells a friend.** Living Ukrainian, short words, the point at the end. No bureaucratic turns («є», «являється», «здійснив»), no calques from English or Russian, no jargon left unexplained. Names in their Ukrainian form. Letters: ’ (U+2019), «», —, and no hyphen instead of a dash.
7. **Different.** At most two facts from one article, not all from the USA and Britain (at least a third from elsewhere), not all built alike: no more than ten lines in a file begin with the same word or lean on the same pattern («… називається ___»).
8. **It stays true.** What can change gets its year («2019 року»).

## What does not go in

- War and its victims, terror, the Holocaust and other massacres, suicide, rape, the death of children, cruelty for its own sake; Russia's war against Ukraine in any form.
- Explicit sex. A joke of the body is fine when it is science (an animal's droppings), not when it is only rude.
- Anything that could hurt a living person: only what they said or did in public and what a serious source reports, in neutral words. Politicians of any side.
- Mocking a people, a religion, an illness or how somebody looks. The wonder is at the world, not at them.
- Questions of other games and quizzes: the wording is always ours.
- Words only one region knows.
