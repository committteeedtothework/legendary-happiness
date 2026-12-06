module.exports = {
  appId: "org.dcsmcraft.launcher",
  productName: "DCSMCRAFT Launcher",
  electronVersion: "45.3.0",
  artifactName: "DCSMCRAFT-Launcher-${version}-Portable.${ext}",
  directories: {
    app: ".desktop-cache/launcher-app",
    output: "dist/launcher-app",
  },
  win: {
    target: [{ target: "portable", arch: ["x64"] }],
    signAndEditExecutable: false,
  },
  portable: { requestExecutionLevel: "user" },
  npmRebuild: false,
  asar: true,
};
