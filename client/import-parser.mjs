import Papa from 'papaparse';
import ExcelJS from 'exceljs';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.min.mjs';
function check(rows){if(rows.length>1001)throw new Error('Preview supports up to 1,000 rows. Split this file first.');if(rows.some(r=>r.length>50))throw new Error('Preview supports up to 50 source columns.');}
export async function parseFile(file,sheet=0){
 const buffer=await file.arrayBuffer(),ext=file.name.split('.').pop().toLowerCase();
 if(ext==='csv'){
  const result=Papa.parse(new TextDecoder().decode(buffer),{skipEmptyLines:'greedy'});if(result.errors.length)throw new Error(result.errors[0].message);check(result.data);
  return {headers:result.data[0]||[],rows:result.data.slice(1).map((values,i)=>({values:Array.from({length:Math.max(values.length,result.data[0]?.length||0)},(_,j)=>String(values[j]??'')),sourceRow:i+2})),mime:'text/csv'};
 }
 if(ext==='xlsx'){
  const workbook=new ExcelJS.Workbook();await workbook.xlsx.load(buffer);const worksheet=workbook.worksheets[sheet];if(!worksheet)throw new Error('This workbook has no worksheets.');
  if(worksheet.actualRowCount>1001||worksheet.actualColumnCount>50)throw new Error('Preview supports 1,000 rows and 50 source columns.');
  const rows=[];worksheet.eachRow((row,index)=>{const values=[];for(let i=1;i<=worksheet.actualColumnCount;i++){const c=row.getCell(i);values.push(c.value instanceof Date?c.value.toISOString().slice(0,10):String(c.text||''));}rows.push({values,sourceRow:index});});check(rows.map(r=>r.values));
  return {headers:rows[0]?.values||[],rows:rows.slice(1),sheets:workbook.worksheets.map(s=>s.name),sheet,mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
 }
 if(ext==='pdf'){
  const task=getDocument({data:new Uint8Array(buffer.slice(0)),isEvalSupported:false});
  try{
   const pdf=await task.promise;if(pdf.numPages>50)throw new Error('Use a PDF with 50 pages or fewer.');let headers=[],anchors=[],rows=[];
   const headerCells=items=>{const cells=[];for(const item of [...items].sort((a,b)=>a.transform[4]-b.transform[4])){const previous=cells.at(-1),gap=previous?item.transform[4]-previous.end:Infinity;if(previous&&gap<=Math.max(10,Math.abs(item.transform[0])*.9)){previous.str+=' '+item.str.trim();previous.end=item.transform[4]+item.width;}else cells.push({str:item.str.trim(),transform:item.transform,end:item.transform[4]+item.width});}return cells;};
   for(let pageNo=1;pageNo<=pdf.numPages;pageNo++){
    const page=await pdf.getPage(pageNo),content=await page.getTextContent();const lines=[];
    for(const item of content.items.filter(i=>i.str?.trim()).sort((a,b)=>b.transform[5]-a.transform[5]||a.transform[4]-b.transform[4])){
     let line=lines.find(l=>Math.abs(l.y-item.transform[5])<3);if(!line){line={y:item.transform[5],items:[]};lines.push(line);}line.items.push(item);
    }
    let headerY=null;
    if(!headers.length){
     const candidates=lines.map(l=>({...l,items:headerCells(l.items)})).filter(l=>l.items.length>=2);
     const header=candidates.find(l=>l.items.some(i=>/business|company|client|phone|email|name/i.test(i.str)))||candidates[0];
     if(!header)continue;headers=header.items.map(i=>i.str.trim());anchors=header.items.map(i=>i.transform[4]);headerY=header.y;
    }
    if(headerY===null){const repeated=lines.find(l=>headerCells(l.items).map(i=>i.str).join('|')===headers.join('|'));if(repeated)headerY=repeated.y;}
    for(const line of lines){
     if(headerY!==null&&line.y>=headerY-3)continue;
     if(line.items.length===1&&/^\s*(page\s*)?\d+(\s*(of|\/)\s*\d+)?\s*$/i.test(line.items[0].str))continue;
     const values=headers.map(()=>'');for(const item of line.items.sort((a,b)=>a.transform[4]-b.transform[4])){let index=0;for(let i=1;i<anchors.length;i++)if(item.transform[4]>=anchors[i]-3)index=i;values[index]+=(values[index]?' ':'')+item.str.trim();}
     if(values.filter(Boolean).length<2||values.join('|')===headers.join('|'))continue;
     rows.push({values,page:pageNo,sourceRow:rows.length+1});
    }
   }
   if(!rows.length)throw new Error('No selectable table text found. Scanned PDFs need OCR; convert to CSV or XLSX first.');check(rows.map(r=>r.values));return {headers,rows,mime:'application/pdf',warning:'PDF extraction needs review. Check every included row and field before importing.'};
  }finally{await task.destroy();}
 }
 throw new Error('Choose CSV, XLSX or a selectable-text PDF.');
}
