// ลายนิ้วมือของผัง ใช้รู้ว่าภาพที่บันทึกไว้ยังตรงกับผังไหม
const mark = (sheet) => require('crypto').createHash('md5').update(JSON.stringify(sheet)).digest('hex').slice(0, 12);
module.exports = { mark };
