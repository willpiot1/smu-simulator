// Frontage survey in Dallas Hall metres. The normal points OUT to the street.
// Each run follows a roof edge, even when the next shop steps back. Coordinates
// are independent of the ordering of ways in the OSM export. Unnamed bays are
// deliberately left unbranded where the survey has no tenant pin.
export function shopSurvey() {
  const list=[];
  const face={E:[1,0],W:[-1,0],S:[0,1],N:[0,-1]};
  // Cross street, facade coordinate, start, then successive demising walls.
  // A bay records end, name, number, masonry, trim, canopy, use, door fraction
  // and (where different) a short inscription and a second line.
  function row(street,side,front,start,...bays) {
    const [nx,nz]=face[side];
    for (const [end,name,number,wall,trim,awning,use,door=0,title=name,small=''] of bays) {
      const mid=(start+end)/2,x=nx?front:mid,z=nz?front:mid;
      const width=end-start;
      list.push({x,z,nx,nz,width,street,name,number,wall,trim,awning,use,door,title,small});
      start=end;
    }
  }
  const plaza=(...a)=>row('Snider Plaza',...a);
  const hill=(...a)=>row('Hillcrest Avenue',...a);
  const red='a32f29',pine='174b3c',black='23282a',navy='16334a',blue='285e92',wine='7a2031',gold='ad7330';
  // Lovers Lane to Rankin
  plaza('E',-324.18,-596,[-586.25,'Shell',7035,'tile','d82324','fuel','market',-.14,'SHELL']);
  plaza('W',-253.65,-581.6,
    [-542.95,'Tom Thumb',7000,'red',wine,'hood','market',.17,'Tom Thumb','FOOD  &  PHARMACY']);
  plaza('E',-312.06,-584.55,[-574,'',0,'cream',navy,'stripe','boutique',-.31],
    [-561,'',0,'rust',pine,'hood','gallery',.26],[-548.1,'',0,'rust',black,'flat','market']);
  plaza('E',-312.15,-548.05,[-540.1,'Trek',7015,'tile',black,'blade','cycle',.22,'TREK']);
  plaza('W',-280.45,-524.15,[-510.1,"Osgood-O'Neil Salon",6932,'cream',black,'flat','studio',.28,"OSGOOD O'NEIL",'S A L O N'],
    [-502.2,'',0,'buff',pine,'hood','gallery',-.26]);
  plaza('W',-279.15,-502.15,[-492.6,'Indulgence Nail Salon',6922,'buff','835664','blade','studio',0,'Indulgence','NAIL SALON'],
    [-482.25,'Short Stop Food to Go',6920,'red',pine,'stripe','cafe',-.24,'SHORT STOP','FOOD TO GO']);
  plaza('W',-279.15,-482.2,[-474.25,'Professional Black Belt Academy',6916,'tile',black,'none','studio',0,'BLACK BELT','ACADEMY'],
    [-460.75,'East Hampton Sandwich Co.',6912,'cream',navy,'stripe','cafe',.24,'EAST HAMPTON','S A N D W I C H   C O.']);
  plaza('W',-272.78,-460.55,[-447.8,'',0,'buff',black,'flat','gallery']);
  plaza('W',-279.7,-447.65,[-441.55,'Wells Fargo',6900,'rust','a2282c','none','bank',0,'WELLS FARGO']);
  row('Rankin Avenue','S',-441.85,-257.9,[-244.85,'Dive Coastal Cuisine',3404,'tile','318994','hood','cafe',-.26,'dive','COASTAL CUISINE']);
  plaza('E',-309.54,-516.4,[-500.27,'',0,'cream','455456','flat','studio']);
  plaza('E',-310.75,-499.95,[-484.82,'The Contact Lens Centers',6921,'buff',blue,'hood','studio',-.18,'CONTACT LENS','C E N T E R S']);
  plaza('E',-308.35,-475,[-463,'',0,'red',wine,'hood','boutique',.28],[-453.1,'',0,'red',black,'flat','studio',-.25]);
  plaza('E',-306.75,-449.06,[-441,'',6901,'buff',navy,'blade','bank']);
  // Rankin to Milton
  plaza('W',-275.38,-419.65,[-394,'CVS Pharmacy',6832,'red','b31d2c','none','market',-.2,'CVS pharmacy']);
  plaza('W',-275.07,-393.95,[-380.6,'Learning Express Toys',6828,'tile','2668a0','toy','market',0,'Learning Express','T O Y S'],
    [-372.5,'Melanie Gayle',6818,'tile',black,'hood','boutique',.25,'MELANIE GAYLE']);
  plaza('W',-274.91,-372.45,[-361.6,'At My Table',0,'cream',pine,'stripe','gallery',-.21,'At My Table'],
    [-351.25,'The Blue Jeans Bar',6810,'rust',navy,'flat','boutique',0,'BLUE JEANS BAR'],
    [-348.18,'',0,'rust',navy,'none','studio']);
  row('Milton Avenue','S',-345.02,-270.85,[-258.5,'Cava Digital Kitchen',6800,'cream',black,'flat','cafe',-.23,'CAVA'],[-246.55,'',0,'cream',gold,'none','gallery']);
  plaza('E',-309.41,-421.15,[-414.95,'Edible Arrangements',0,'tile',red,'hood','market',-.18,'Edible'],
    [-409.24,'Goo Goo Eyes',0,'tile',black,'blade','studio',.23,'GOO GOO EYES'],
    [-401.8,'Kidswap Consignment Shop',0,'buff','346f74','stripe','boutique',-.21,'KIDSWAP'],
    [-383.55,'Pierce Hardware',0,'rust',pine,'hood','market',0,'PIERCE','H A R D W A R E']);
  plaza('E',-311.55,-383.35,[-370.95,'',0,'red',wine,'hood','clinic',.26]);
  plaza('E',-311.48,-367.1,[-354.61,'Citra Urgent Care',3414,'tile','2b7f87','flat','clinic',0,'CITRA','URGENT CARE']);
  // Milton to Westminster
  plaza('W',-273.55,-323.08,[-316.64,'',0,'buff',navy,'blade','boutique',.21]);
  plaza('W',-272.92,-316.56,[-304.4,'',0,'cream',black,'stripe','boutique',-.24],
    [-294.45,'',0,'tile','748467','hood','gallery',.24],[-285.6,'',0,'red',black,'none','market'],
    [-270.65,'Food From Galilee',6710,'buff',pine,'hood','cafe',-.23,'FOOD FROM GALILEE'],
    [-260.75,'Yumilicious',6706,'tile','c74780','stripe','cafe',.24,'yumilicious'],[-252.75,'',0,'tile','56657d','flat','studio']);
  plaza('E',-310.54,-326.48,[-311.7,'',0,'buff',black,'flat','gallery',-.23],[-303.5,'',0,'tile',wine,'hood','boutique',.25],
    [-291.2,'',0,'cream',black,'stripe','market'],[-281.5,'',0,'cream','455354','none','studio',.26],
    [-265.7,'',0,'buff',navy,'hood','gallery',-.19],[-253.57,'',0,'rust',pine,'stripe','cafe']);
  // Westminster to Daniel
  plaza('W',-260.6,-227.05,[-207,'Sweet Paris Crêperie & Café',6632,'tile','568e80','paris','cafe',.16,'Sweet Paris','CRÊPERIE  &  CAFÉ']);
  plaza('W',-272.65,-205.8,[-198.6,'',0,'cream',black,'stripe','boutique',.24]);
  plaza('E',-309.14,-217.15,[-205.5,'',0,'red',navy,'flat','gallery',.25],[-197.26,'',0,'tile',black,'hood','studio'],
    [-186.3,'',0,'buff',wine,'stripe','boutique',-.22],[-173.5,'',0,'cream',pine,'hood','market',.25],
    [-159.97,'',0,'rust','282828','flat','gallery',-.21]);
  plaza('E',-309.1,-159.88,[-147.51,"Kuby's Sausage House",6601,'buff','31503d','bavaria','deli',0,"Kuby’s",'SAUSAGE HOUSE']);
  // Hillcrest's east-facing storefronts and the corner returns
  hill('E',-216.07,-523.78,[-505.5,'',0,'red',blue,'hood','studio',-.25],
    [-497.25,'Nu-Care Cleaners',6927,'tile','246882','flat','studio',.23,'NU-CARE','CLEANERS'],
    [-484.24,'Sarkis Oriental Rugs',0,'cream',wine,'hood','rugs',0,'SARKIS','ORIENTAL RUGS']);
  // Burger House is a tenant pin in a gap between the two surveyed shells.
  hill('E',-214.45,-480.18,[-469.08,'Burger House',6913,'tile','be2b28','burger','diner',.19,'BURGER HOUSE','SINCE 1951']);
  hill('E',-214.43,-461.45,[-447,'Bank of America',6901,'buff','1d467b','flat','bank',0,'BANK OF AMERICA']);
  hill('E',-219.44,-415.8,[-410.8,'Comerica Bank',6829,'red',navy,'none','bank',0,'Comerica']);
  hill('E',-212.74,-392.81,[-377,'Bibbentucker’s',6817,'rust',black,'stripe','studio',.24,'Bibbentuckers'],
    [-365,'',0,'cream',pine,'hood','boutique',-.25],[-353,'',0,'buff',navy,'flat','clinic'],[-341.8,'',0,'buff',black,'none','gallery',.23]);
  hill('E',-214.14,-327.4,[-309.12,'Starbucks',6733,'rust','006241','coffee','cafe',-.21,'STARBUCKS','COFFEE'],[-298.66,'',0,'rust',black,'flat','gallery',.22]);
  hill('E',-213.49,-298.52,[-285.2,'White Rock Coffee',6715,'tile','253541','coffee','cafe',.22,'WHITE ROCK','C O F F E E'],
    [-273.4,'',0,'cream',pine,'none','studio',-.22]);
  hill('E',-212.95,-273.2,[-262.53,'',0,'red','263333','flat','boutique',.28],[-250.38,'',0,'buff',wine,'stripe','cafe']);
  hill('E',-212.48,-227.29,[-209.03,"Bubba's Cooks Country",6617,'tile','b62521','deco','diner',-.12,"BUBBA’S",'COOKS COUNTRY']);
  hill('E',-213.31,-203.72,[-196.51,'',0,'red',black,'stripe','gallery',.23],
    [-188.47,'Casa Costa',6611,'cream',black,'none','gallery',0,'CASA COSTA'],
    [-179.53,'',0,'cream','716052','hood','boutique',-.23],
    [-168.8,'Mustang Donuts',6601,'tile','bd262e','donuts','bakery',.23,'MUSTANG','D O N U T S']);
  hill('E',-211.6,-168.61,[-147.43,'Cotton Island',0,'tile','387e8c','stripe','boutique',-.23,'COTTON ISLAND']);
  row('Daniel Avenue','S',-147.22,-235.81,[-223.31,"JD's Chippery",0,'red',wine,'hood','bakery',.24,"JD’s Chippery"],[-212.06,'',0,'tile','387e8c','stripe','boutique']);
  hill('W',-281.68,-109.05,[-97.5,'Foxtrot Market',6565,'cream',black,'flat','market',0,'foxtrot'],[-82.1,'Hola HP',6565,'tile',navy,'none','studio',.21,'HOLA HP']);
  hill('E',-244.5,-50.9,[-24.4,'',6501,'red',navy,'none','bank']);
  hill('E',-244,69.8,[85.9,'',0,'cream',black,'stripe','boutique',.24]);
  hill('E',-244.61,91.18,[104.18,'Chick-fil-A',6423,'red','ba1d32','hood','diner',0,'Chick-fil-A']);
  hill('E',-242.09,104.41,[113.7,'',0,'rust',black,'flat','market',-.24],[122.6,'',0,'cream','647669','hood','studio',.24]);
  hill('E',-241.23,122.82,[128.7,"Jimmy John's",6411,'red',black,'blade','diner',.24,"JIMMY JOHN’S",'SANDWICHES']);
  hill('E',-242.12,128.92,[140.8,'',0,'tile',pine,'stripe','market',-.21]);
  hill('E',-243.2,141,[152.3,'',0,'cream','45618a','flat','boutique',.24],
    [161.57,'Baldo’s Ice Cream & Coffee',6401,'tile','6694a0','stripe','cafe',0,'Baldo’s','ICE CREAM & COFFEE']);
  row('McFarlin Boulevard','S',161.81,-265.2,[-244,'Original ChopShop',6401,'cream','4d7451','flat','cafe',.23,'Original ChopShop']);
  row('McFarlin Boulevard','S',155.98,-282.17,[-269.6,'Olivella’s Neo Pizza Napoletana',3406,'rust',wine,'hood','cafe',0,'Olivella’s','PIZZA NAPOLETANA']);
  hill('E',-242.2,194.45,[199,'',0,'cream',black,'blade','studio']);
  hill('E',-241.6,204.45,[213.19,'',0,'tile',pine,'hood','gallery']);
  hill('E',-244.1,213.43,[227.1,'',0,'buff',navy,'none','clinic',.25]);
  hill('E',-242,227.3,[238.6,'',0,'rust',wine,'flat','market',-.24],[248.18,'',0,'red',black,'stripe','boutique',.24]);
  hill('E',-243.8,248.41,[261.5,'',0,'tile','3c5e64','hood','gallery',-.23],[277.14,'TanMe',0,'buff',gold,'blade','studio',0,'TanMe']);
  hill('E',-242.88,297.94,[315.75,'7-Eleven',6229,'tile','147448','seven','market',.17,'7-ELEVEN']);
  row('Asbury Avenue','N',300.37,-277.72,[-264,'New York Sub',3411,'rust',pine,'hood','diner',-.23,'NEW YORK SUB']);
  hill('E',-243.66,316.03,[340.41,'Bank of Texas',6215,'red',navy,'none','bank',.18,'BANK OF TEXAS']);
  hill('E',-242.12,356.02,[376.3,'Bank of Texas Mortgage',6207,'buff',navy,'flat','bank',-.25,'BANK OF TEXAS','MORTGAGE']);
  return list;
}
