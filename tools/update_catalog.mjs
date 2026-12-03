// After editing the catalogue definitions, intentionally refresh the initial API/mobile seed.
// Existing PostgreSQL menu rows are managed by admin and are never overwritten.
import fs from 'node:fs';
import {seedState,MAINS,CURRIES,EXTRAS,SUB_FILLINGS,KOTTU_TYPES,FRIED_RICE_TYPES} from '../web/dist/engine.js';
import {PHOTO_SPRITES} from '../web/dist/photo-assets.js';
const initial=seedState();
for (const row of initial.stock) row.qty=0;
const data={menu:initial.menu,stock:initial.stock,mains:MAINS,curries:CURRIES,extras:EXTRAS,variants:{sub:SUB_FILLINGS,kottu:KOTTU_TYPES,friedrice:FRIED_RICE_TYPES},sprites:PHOTO_SPRITES,settings:{name:'FOODY',address:'',latitude:6.9271,longitude:79.8612,locationConfigured:false,open:false,deliveryRadiusKm:15,deliveryFee:250,onlinePayments:false,uber:false,pickme:false,koko:false}};
for(const file of ['shared/catalog.json','mobile/assets/catalog.json'])fs.writeFileSync(new URL('../'+file,import.meta.url),JSON.stringify(data,null,2)+'\n');
console.log('Updated initial seed only. Existing restaurant data is preserved.');
