/**
 * The union of every game's routes. Add a new game's route type here
 * (type-only, so the core never loads a game's code through this file).
 */
import type { SpyRoute } from './spy/routes';
import type { MafiaRoute } from './mafia/routes';
import type { BunkerRoute } from './bunker/routes';
import type { TlumachRoute } from './tlumach/routes';
import type { ArtistRoute } from './artist/routes';
import type { TelephoneRoute } from './telephone/routes';
import type { JustoneRoute } from './justone/routes';
import type { CodenamesRoute } from './codenames/routes';
import type { BalderdashRoute } from './balderdash/routes';
import type { FibsRoute } from './fibs/routes';

export type GameRoute = SpyRoute | MafiaRoute | BunkerRoute | TlumachRoute | ArtistRoute | TelephoneRoute | JustoneRoute | CodenamesRoute | BalderdashRoute | FibsRoute;
