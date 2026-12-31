import item0 from './items/duty-handgun.js';
import item1 from './items/taser.js';
import item2 from './items/pepper-spray.js';
import item3 from './items/expandable-baton.js';
import item4 from './items/pump-shotgun.js';
import item5 from './items/beanbag-shotgun.js';
import item6 from './items/patrol-rifle.js';
import item7 from './items/pepperball-launcher.js';
import item8 from './items/compact-smg.js';
import item9 from './items/marksman-rifle.js';
import item10 from './items/swat-rifle.js';
import item11 from './items/breaching-shotgun.js';

export const items = [item0, item1, item2, item3, item4, item5, item6, item7, item8, item9, item10, item11];
export const byId = Object.fromEntries(items.map(x=>[x.id,x]));
export default items;
