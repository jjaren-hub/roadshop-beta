const categories = {
  Trucking: {Income:['Linehaul','Empty mile pay','Fuel surcharge','Fuel reimbursement','Detention / layover','Detention','Layover','TONU','Bonus','Other income'],Expense:['Diesel','DEF','Lease payment','Truck interest','Dispatch fees','Repairs & maintenance','Insurance','Tolls & permits','Other expense'],Transfer:['Escrow contribution','Escrow release','Maintenance escrow contribution','Maintenance escrow release','Tire escrow contribution','Tire escrow release','Advance repayment','Advance received','Truck principal','Buyout reserve','Owner transfer']},
  Mechanic: {Income:['Labor','Parts billed','Service call','Mileage charge','Diagnostic fee','Shop supplies','Minimum service call','Other income'],Expense:['Parts purchased','Labor cost','Travel cost','Shop supplies','Tool rental','Insurance','Shop rent','Subcontract labor','Other expense'],Transfer:['Owner transfer','Equipment reserve','Sales tax collected']}
};
for(const trade of ['General contractor','Other business']){
  categories[trade]={Income:['Services','Sales','Other income'],Expense:['Supplies','Equipment','Insurance','Office rent','Advertising','Other expense'],Transfer:['Owner transfer','Reserve']};
}

// Keep standard categories selectable alongside custom and imported categories, even with no matching rows.
function ledgerCategoryOptions(trade,observed=[]){return [...new Set([...Object.values(categories[trade]||{}).flat(),...observed])].sort((a,b)=>a.localeCompare(b));}

// Reuse recorded categories only for this business's selected trade and entry type.
function entryCategoryOptions(trade,type,rows=[]){return [...new Set([...(categories[trade]?.[type]||[]),...rows.filter(r=>r.trade===trade&&r.type===type).map(r=>r.category).filter(c=>typeof c==='string'&&c.trim())])];}
