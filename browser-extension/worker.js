chrome.runtime.onInstalled.addListener(()=>{
 chrome.contextMenus.create({id:'check',title:'Check this company with EthicalAlt',contexts:['selection']});
});
chrome.contextMenus.onClicked.addListener(info=>{
 if(info.menuItemId!=='check')return;
 const value=(info.selectionText||'').trim();
 const fragment=value.length<=160&&!/[\r\n\t@]/.test(value)?'#q='+encodeURIComponent(value):'';
 chrome.tabs.create({url:'https://ethicalalt-production.up.railway.app/pro'+fragment});
});
