import assert from 'node:assert/strict';

export async function checkChart(page,root){
 const saved=await page.evaluate(()=>BookStore.getItem('roadshop-ledger-v1'));
 const values=()=>page.locator('.driver-summary strong').allTextContents();
 const fillBooks=async rows=>{
   await page.evaluate(async rows=>BookStore.setItem('roadshop-ledger-v1',JSON.stringify(rows)),rows);
   await page.reload();await page.locator('.driver-summary').waitFor();
 };
 const month=await page.locator('input[type=month]').inputValue();
 const date=month+'-01',income={id:'fixture-income',trade:'Trucking',ref:'',note:'',date,type:'Income',category:'Linehaul',cents:10000},cost={id:'fixture-fuel',trade:'Trucking',ref:'',note:'',date,type:'Expense',category:'Diesel',cents:2500};
 const view=name=>page.locator('.driver-chart').getByRole('button',{name,exact:true}).click();
 await fillBooks([]);assert.deepEqual(await values(),['$0.00','$0.00','$0.00']);
 await fillBooks([income,cost]);assert.deepEqual(await values(),['$100.00','$25.00','$75.00']);
 await view('Overview');await page.getByRole('button',{name:'Net profit · $75.00 · 75.0%'}).click();
 assert.match(await page.locator('.driver-chart [role=status]').innerText(),/75.0%/);
 await view('Revenue');await page.getByRole('button',{name:'Linehaul · $100.00 · 100.0%'}).waitFor();
 await view('Expenses');await page.getByRole('button',{name:'Diesel · $25.00 · 100.0%'}).waitFor();
 await fillBooks([cost]);assert.deepEqual(await values(),['$0.00','$25.00','-$25.00']);
 await page.getByRole('button',{name:'Loss · -$25.00 · 100.0%'}).waitFor();
 await fillBooks([income,{...cost,cents:12000}]);assert.deepEqual(await values(),['$100.00','$120.00','-$20.00']);
 await page.getByRole('button',{name:'Loss · -$20.00 · 16.7%'}).waitFor();
 await fillBooks([{...income,sign:-1,reversalOf:'prior'}]);assert.deepEqual(await values(),['-$100.00','$0.00','-$100.00']);
 await view('Revenue');await page.getByRole('button',{name:'Linehaul · -$100.00 · 100.0%'}).waitFor();
 await page.locator('input[type=month]').fill('2000-01');assert.deepEqual(await values(),['$0.00','$0.00','$0.00']);
 for(const kind of ['income','expense']){
   await page.getByRole('link',{name:'Add '+kind,exact:true}).first().click();
   assert.equal(await page.getByLabel('Accounting classification').inputValue(),kind==='income'?'revenue':'expense');
   await page.goto(root+'workspace.html?home=1');await page.locator('.driver-summary').waitFor();
 }
 await page.evaluate(raw=>BookStore.setItem('roadshop-ledger-v1',raw||'[]'),saved);
 await page.reload();await page.locator('.driver-summary').waitFor();
}
