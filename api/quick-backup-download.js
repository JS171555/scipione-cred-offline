import{issueQuickBackupUrl}from'../src/server/quick-backup-api.js';
export default function handler(req,res){return issueQuickBackupUrl(req,res,'download')}
