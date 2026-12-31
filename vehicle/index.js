import item0 from './items/sheriff-caprice.js';
import item1 from './items/sheriff-explorer.js';
import item2 from './items/sheriff-tahoe.js';
import item3 from './items/sheriff-f150.js';
import item4 from './items/police-caprice.js';
import item5 from './items/police-explorer.js';
import item6 from './items/police-charger.js';
import item7 from './items/police-tahoe.js';
import item8 from './items/pool-unmarked.js';
import item9 from './items/pool-traffic.js';
import item10 from './items/pool-swat.js';
import item11 from './items/pool-rescue.js';

export const items = [item0, item1, item2, item3, item4, item5, item6, item7, item8, item9, item10, item11];
export const byId = Object.fromEntries(items.map(x=>[x.id,x]));
export default items;
