"""Deterministic fictional demo data. No scraped or real property records."""
import json, random, uuid
from pathlib import Path
from datetime import date, timedelta
R = random.Random(20261128)
OUT = Path(__file__).resolve().parent
NS = uuid.UUID('707fb053-a2b7-4e5a-bb93-83053215cbe0')
def uid(key): return str(uuid.uuid5(NS,key))
areas = [('Dhanmondi',24000),('Uttara',20000),('Mirpur',15000),('Mohammadpur',17000),('Bashundhara',25000),('Badda',17000),('Khilgaon',15000),('Banani',35000),('Gulshan',42000),('Rampura',17000),('Lalmatia',23000),('Tejgaon',21000)]
labels = ['Urban Nest','Greenview Residence','Sunlit Court','Maple House','Quiet Corner','Cedar Terrace','Skyline Flats','Riverlight Homes','Lotus Court','Amber Residence']
properties=[]; reviews=[]
for a,(area,base) in enumerate(areas):
 for i,label in enumerate(labels):
  n=a*10+i+1; pid=uid(f'property-{n}'); beds=[0,1,2,2,3,3,4,1,2,3][i]; kind='STUDIO' if beds==0 else 'APARTMENT'; baths=max(1,min(3,beds)); area_sqft=R.randint(350,480) if beds==0 else beds*350+R.randrange(0,251,25)
  rent=max(6500,round((base*(0.48+0.26*beds)+R.randint(-2000,2000))/500)*500)
  fee=R.randrange(1000,4501,500); util=R.randrange(1000,3501,500); dep=rent*(1+i%2); amen=['WATER_SUPPLY'];
  for x,p in [('LIFT',.75),('BACKUP_POWER',.55),('BALCONY',.72),('PARKING',.46),('CCTV_COMMON_AREAS',.66),('INTERNET_READY',.74),('WHEELCHAIR_ACCESS',.26)]:
   if R.random()<p: amen.append(x)
  furnishing=['UNFURNISHED','SEMI_FURNISHED','FURNISHED'][i%3]; metro=R.randrange(300,3501,100); noise=['LOW','MODERATE','HIGH'][R.randrange(3)]; pets=i%3!=0; status='AVAILABLE' if i!=9 else 'UNAVAILABLE'
  # All estimates, descriptions and reviews are fictional, not factual statements about neighborhoods.
  pr=dict(id=pid,slug=f'{area.lower()}-{n:03d}',title=f'{label} {n:03d}',city='Dhaka',country='Bangladesh',neighborhood=area,currency='BDT',propertyType=kind,bedrooms=beds,bathrooms=baths,areaSqft=area_sqft,monthlyRent=rent,serviceCharge=fee,estimatedMonthlyUtilities=util,securityDeposit=dep,oneTimeFee=0,minimumLeaseMonths=[6,12,12][i%3],furnishing=furnishing,amenities=amen,petsAllowed=pets,estimatedTransitDistanceM=metro,estimatedNoiseLevel=noise,status=status,availableFrom='2026-12-01' if status=='AVAILABLE' else None,description=f'Fictional {kind.lower()} with {beds} bedroom(s), {baths} bathroom(s), {furnishing.lower().replace("_"," ")} interior and {", ".join(x.lower().replace("_"," ") for x in amen)}. All details are simulated for software testing.',imageUrls=[f'/images/properties/apt-{(a*3+i)%12+1}.jpg',f'/images/properties/apt-{(a*3+i+4)%12+1}.jpg',f'/images/properties/apt-{(a*3+i+8)%12+1}.jpg'],sourceType='SYNTHETIC',isSynthetic=True,updatedAt='2026-11-28T00:00:00Z')
  properties.append(pr)
  for j in range(6):
   aspect=['MAINTENANCE','NOISE','VALUE','TRANSIT','AMENITIES','MANAGEMENT'][j]; rating=R.choices([1,2,3,4,5],[3,8,19,38,32])[0]
   phrases={'MAINTENANCE':('Maintenance requests were handled promptly in this simulated stay.','Maintenance requests took longer than expected in this simulated stay.'),'NOISE':('The apartment felt fairly quiet in this fictional experience.','Noise was a recurring issue in this fictional experience.'),'VALUE':('The listed cost felt reasonable for the simulated space.','The simulated recurring charges felt higher than expected.'),'TRANSIT':('The simulated trip to local transport was convenient.','The simulated walk to transport felt inconvenient.'),'AMENITIES':('The listed facilities were useful in this fictional stay.','Some listed facilities did not meet expectations in this fictional stay.'),'MANAGEMENT':('Communication was clear in this fictional tenancy.','Communication could have been clearer in this fictional tenancy.')}
   text=phrases[aspect][0 if rating>=4 else 1] if rating!=3 else f'The simulated experience with {aspect.lower()} was mixed; there were both positive and negative points.'
   reviews.append(dict(id=uid(f'review-{n}-{j}'),propertyId=pid,displayName=f'Demo tenant {n:03d}-{j+1}',rating=rating,aspect=aspect,content=text,moderationStatus='APPROVED',isSynthetic=True,createdAt=(date(2026,11,20)-timedelta(days=j*11+n%5)).isoformat()+'T00:00:00Z'))
seed=dict(schemaVersion=1,seed=20261128,notice='Entirely synthetic. Not actual listings, rental prices, reviews, availability or verified neighborhood information. Currency BDT; integer major units.',properties=properties,reviews=reviews)
(OUT/'seed-data.json').write_text(json.dumps(seed,indent=2,ensure_ascii=False)+'\n')
# Deterministic filter oracle; separate from vector-semantic judgments.
cases=[]
for a,(area,base) in enumerate(areas):
 for k in range(3):
  cap=round(base*(1.05+k*.35)/500)*500; beds=[1,2,3][k]; required=['LIFT'] if k==1 else []
  ids=[p['id'] for p in properties if p['neighborhood']==area and p['status']=='AVAILABLE' and p['bedrooms']>=beds and p['monthlyRent']+p['serviceCharge']+p['estimatedMonthlyUtilities']<=cap and all(x in p['amenities'] for x in required)]
  cases.append(dict(id=f'FILTER-{a+1:02d}-{k+1}',question=f'Find homes in {area} with at least {beds} bedrooms and a total monthly budget of BDT {cap}'+(' and a lift' if required else '')+'.',filters=dict(neighborhood=area,minBedrooms=beds,maxTotalMonthlyCost=cap,requiredAmenities=required,status='AVAILABLE'),expectedEligiblePropertyIds=ids,expectedAbstainIfEmpty=not ids))
for p in properties[::10]:
 cases.append(dict(id='COST-'+p['slug'],question=f"What is the estimated total monthly cost and move-in cost for {p['title']}?",propertyId=p['id'],expectedTotalMonthlyCost=p['monthlyRent']+p['serviceCharge']+p['estimatedMonthlyUtilities'],expectedMoveInCost=p['monthlyRent']+p['serviceCharge']+p['securityDeposit']+p['oneTimeFee']))
(OUT/'eval-cases.json').write_text(json.dumps(dict(notice='Synthetic deterministic regression fixtures, not independent research ground truth. Manually annotate separate semantic benchmark.',cases=cases),indent=2)+'\n')
assert len(properties)==120 and len(reviews)==720 and len({p['id'] for p in properties})==120 and all(r['propertyId'] in {p['id'] for p in properties} for r in reviews)
print(f'{len(properties)} properties; {len(reviews)} reviews; {len(cases)} regression cases')
