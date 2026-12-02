'use strict';
const seasonalBanners = {12:'holiday.webp'};
function seasonalBanner(date){return seasonalBanners[date.getMonth()+1] || 'earnkeep-banner.webp';}
function refreshBanner(){
  for(const image of document.querySelectorAll('img[src$="earnkeep-banner.webp"],img[src$="holiday.webp"]')) image.src=seasonalBanner(new Date());
}
document.addEventListener('DOMContentLoaded',refreshBanner);
window.addEventListener('pageshow',refreshBanner);
document.addEventListener('visibilitychange',refreshBanner);
