import json
from datetime import date
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'backend'/'data'/'demo_seed.json'
manufacturers=[{'id':f'mfr-{i:02d}','name':f'Fictional Demo Manufacturer {i:02d}'} for i in range(1,4)]
retailers=[{'id':f'ret-{i:02d}','name':f'Demo Retail Pharmacy {i:02d}'} for i in range(1,6)]
wholesalers=[{'id':f'wh-{i:02d}','name':f'Demo Distribution Hub {i:02d}'} for i in range(1,4)]
medicines=[]; batches=[]; packages=[]
for i in range(1,31):
    mfr=manufacturers[(i-1)%3]
    medicine={'id':f'med-{i:03d}','name':f'Demo Medicine {i:03d}','strength':f'{5+(i%8)*5} mg','manufacturer_id':mfr['id'],'manufacturer':mfr['name'],'record_status':'fictional demo'}
    medicines.append(medicine)
for i in range(1,101):
    med=medicines[(i-1)%len(medicines)]
    batch={'id':f'batch-{i:03d}','medicine_id':med['id'],'batch_number':f'DM{i:05d}','manufacture_date':'2025-01-15','expiry_date':f'{2027+(i%2)}-{(i%12)+1:02d}-28','status':'fictional demo'}
    batches.append(batch)
    for j in range(1,4):
        packages.append({'id':f'pkg-{i:03d}-{j:02d}','batch_id':batch['id'],'serial_number':f'PKG-DM{i:05d}-{j:02d}','identifier_type':'demo only'})
result={'notice':'All records in this file are fictional demonstration data. They are not official CDSCO records or real manufacturers.','manufacturers':manufacturers,'retailers':retailers,'wholesalers':wholesalers,'medicines':medicines,'batches':batches,'packages':packages}
OUT.write_text(json.dumps(result,indent=2),encoding='utf-8')
print(f'Wrote {len(manufacturers)} manufacturers, {len(retailers)} retailers, {len(wholesalers)} wholesalers, {len(medicines)} medicines, {len(batches)} batches and {len(packages)} packages to {OUT}')
