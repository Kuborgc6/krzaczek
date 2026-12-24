import { postawRodzine } from './rodzina.ts';

/** Wspólny serwer do oglądania, z wyłączonym zapisem. Próby zapisu stawiają własny. */
await postawRodzine({ port: 4173 });
