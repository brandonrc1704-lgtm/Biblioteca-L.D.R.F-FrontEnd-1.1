// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  production: false,
  apiBaseUrl: 'http://localhost:5078/api',
  apiTimeoutMs: 3000,
  firebaseConfig: {
    apiKey: "AIzaSyDU54axUCs8Op0_yir0ETPUrd9slsx874k",
    authDomain: "tienda-batarazo.firebaseapp.com",
    projectId: "tienda-batarazo",
    storageBucket: "tienda-batarazo.firebasestorage.app",
    messagingSenderId: "736176654715",
    appId: "1:736176654715:web:7145c917a3d749f51255de"
  }
};
/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
