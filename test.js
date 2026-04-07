const { app } = require('electron');
app.whenReady().then(() => {
  console.log("TEST isPackaged:", app.isPackaged);
  console.log("TEST resourcesPath:", process.resourcesPath);
  app.quit();
});
