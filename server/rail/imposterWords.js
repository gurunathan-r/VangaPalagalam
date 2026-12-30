// Pair familiar terms within a theme. The shared setting gives both sides
// something useful to describe without making the words identical.
const themes=[
 ['apple,pear,peach,plum,mango,papaya,banana,guava,orange,pineapple','fresh,dried,sliced,frozen,chopped,peeled,ripe,organic'],
 ['bread,bagel,bun,roll,toast,wrap,croissant,muffin,biscuit,waffle','warm,toasted,buttered,homemade,mini,plain,sweet,crispy'],
 ['tea,coffee,cocoa,latte,milk,chai,lemonade,cider,matcha,juice','iced,hot,sweet,unsweetened,bottled,homemade,spiced,chilled'],
 ['soup,stew,curry,risotto,pasta,noodles,rice,porridge,broth,gravy','hot,mild,spicy,homemade,creamy,savory,vegetable,mushroom'],
 ['shirt,jacket,hoodie,sweater,coat,vest,blouse,scarf,dress,cardigan','blue,black,striped,plain,oversized,lightweight,warm,vintage'],
 ['chair,bench,stool,table,desk,shelf,wardrobe,cabinet,bookcase,bed','wooden,painted,vintage,small,modern,old,white,handmade'],
 ['notebook,sketchbook,diary,planner,folder,binder,album,card,envelope,booklet','plain,striped,blue,green,red,small,large,recycled'],
 ['bike,scooter,car,van,truck,bus,tractor,tram,train,motorcycle','red,yellow,white,blue,electric,old,mini,new'],
 ['boat,ferry,yacht,canoe,kayak,raft,sailboat,houseboat,ship,gondola','small,large,red,white,wooden,old,blue,model'],
 ['guitar,violin,cello,flute,trumpet,clarinet,saxophone,keyboard,drum,harmonica','vintage,new,small,beginner,secondhand,broken,toy,practice'],
 ['rose,daisy,tulip,lily,orchid,poppy,carnation,iris,dahlia,geranium','pink,white,red,purple,potted,artificial,dried,fresh'],
 ['beach,forest,lake,river,meadow,garden,park,waterfall,cliff,island','quiet,remote,misty,sunny,windy,rocky,shaded,foggy'],
 ['cabin,cottage,house,barn,shop,studio,office,library,school,museum','old,new,empty,busy,quiet,small,wooden,brick'],
 ['lamp,lantern,candle,torch,nightlight,lightbulb,spotlight,beacon,flashlight,streetlight','bright,dim,broken,old,new,white,yellow,red'],
 ['ball,helmet,bat,racket,glove,net,goal,whistle,jersey,skateboard','new,old,blue,red,cheap,expensive,mini,practice']
];

const pairs=[];
for(const [terms,descriptions] of themes){
 const nouns=terms.split(',');
 for(const description of descriptions.split(',')){
  for(let i=0;i<nouns.length;i++){
   pairs.push([description+' '+nouns[i],description+' '+nouns[(i+1)%nouns.length]]);
  }
 }
}
export const themedWordPairs=pairs;
