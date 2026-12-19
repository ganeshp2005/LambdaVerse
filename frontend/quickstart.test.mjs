import {chromium} from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({channel:"msedge"});
try {
 const page = await browser.newPage({reducedMotion:"reduce",viewport:{width:390,height:844}});
 page.setDefaultTimeout(20000);
 await page.goto("http://localhost:5173");
 const click = name=>page.getByRole("button",{name,exact:true}).click();
 await page.getByText("Demo Mode",{exact:true}).waitFor();
 await page.locator(".online").waitFor();
 await click("Menu");
 await page.getByRole("link",{name:"Event Triggers"}).click();
 for (const [source,label] of Object.entries({api:"API Gateway",s3:"Amazon S3",schedule:"EventBridge"})){
   await click(label);
   await click("Create and enable "+label+" demo");
   await page.getByText(label+" · Enabled",{exact:true}).waitFor();
   await page.locator('select[aria-label="Select function"]:enabled').waitFor();
   const name=await page.getByLabel("Select function").inputValue();
   assert(name.startsWith(source+"-demo-"));
   try {
     await page.reload();
     await page.getByRole("button",{name:"Deploy Function"}).waitFor();
     assert.equal(await page.getByLabel("Select function").inputValue(),name);
     await click(label);
     await page.getByText(label+" · Enabled",{exact:true}).waitFor();
     page.once("dialog",d=>d.accept());
     await click("Delete");
     await page.getByRole("button",{name:"Create Function"}).waitFor();
   } finally {
     await page.request.delete("http://localhost:5173/local/functions/"+name,{data:{confirm:name}});
   }
 }
 console.log("Mobile demo shortcuts and reload passed");
} finally {await browser.close()}
