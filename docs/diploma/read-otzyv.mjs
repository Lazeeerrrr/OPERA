import mammoth from 'mammoth';
const result = await mammoth.extractRawText({
  path: 'C:\\Users\\MineDeb\\Downloads\\Otzyv_Kerimov.docx',
});
console.log(result.value);
