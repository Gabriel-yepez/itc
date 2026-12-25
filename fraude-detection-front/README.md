# Fraude Detection — Frontend

## Conexión con la API

```bash
pnpm install
pnpm dev            # http://localhost:5173 — /api se reenvía a FastAPI (127.0.0.1:8000)
```

La API debe estar corriendo (ver `../api-fraude-detection`). En desarrollo local sin HTTPS,
el backend necesita `FRAUDE_COOKIE_SEGURA=false`.

### Interfaz

```
src/
├── index.css                 Tailwind 4: tokens del diseño en @theme (colores, fuentes, animaciones)
├── rutas.ts                  URLs de la app y reglas de redirección (probadas en rutas.test.ts)
├── App.tsx                   aplica las redirecciones y decide la pantalla según la sesión
├── sesion/useSesion.ts       verifica la cookie al cargar y escucha el aviso de sesión expirada
├── pantallas/
│   ├── PantallaLogin.tsx…    ingreso, doble factor y cambio de contraseña
│   ├── cuenta/               perfil y los formularios que comparte con el ingreso
│   └── analisis/             armazón de la app, formulario, historial, resultado y seguridad
├── componentes/              Roseta, MenuUsuario, Dialogo, GraficoDigitos (SVG), Campos, Aviso, Desplegable, Nivel…
└── utilidades/
    ├── csv.ts                reconoce el formato de un extracto (codificación, separadores, columna)
    ├── explicacion.ts        traduce el resultado estadístico a frases llanas
    └── …                     formato es-VE, etiquetas, lectura de montos "1.234,56"
```

### Rutas

Es una SPA con React Router: cada pantalla tiene su URL, así que recargar, «atrás» y los enlaces
directos funcionan. En producción Caddy devuelve `index.html` para cualquier ruta (`try_files`).

| Ruta | Pantalla |
|---|---|
| `/` | redirige a `/analisis/nuevo` (o a `/login` sin sesión) |
| `/login`, `/login/verificacion` | ingreso y código de doble factor |
| `/cuenta/contrasena`, `/cuenta/segundo-factor` | pasos obligatorios antes de usar la app |
| `/dashboard` | panel: métricas de los análisis por periodo (se llega desde el logotipo) |
| `/analisis` | historial |
| `/analisis/nuevo` | formulario (sigue montado al cambiar de página: no se pierde lo escrito) |
| `/analisis/:id` | un análisis guardado |
| `/analisis/sin-guardar` | resultado que no se guardó: vive en memoria, al recargar lleva a `/analisis` |
| `/auditoria` | registro de seguridad, solo administradores |
| `/perfil` | la propia cuenta: nombre visible, contraseña y verificación en dos pasos |

`redireccion()` en `rutas.ts` es la única regla de acceso: envía al paso de ingreso que falte y, al
terminar, devuelve a la página que se pedía (guardada en el estado del historial, nunca en la URL, y
solo si es interna). Es comodidad, no seguridad: los permisos los hace cumplir la API.

```bash
pnpm test           # rutas, detección de CSV y explicación del resultado, con el runner de Node
```

### Diseño

La idea es el **papel de seguridad** de cheques y billetes: fondo verde agua, tinta petróleo y hojas
blancas. Lo único ornamental es la **roseta** (`componentes/Roseta.tsx`), y además informa: cada
pétalo es un primer dígito, así que sale regular con montos naturales y deforme si están fabricados.

- **Tailwind 4** sin archivo de configuración: los tokens de `@theme` (`src/index.css`) generan las
  clases (`bg-papel`, `text-petroleo`) y las piezas comunes son utilidades: `titulo`, `cifra`,
  `hoja`, `control`, `etiqueta`, `boton-primario`, `boton-secundario`, `enlace`.
- **Una sola familia**, Archivo Variable, servida desde el propio sitio vía `@fontsource`: la CSP de
  producción (`font-src 'self'`) bloquearía Google Fonts.
- **El resultado responde primero** (qué tan naturales parecen los montos), luego explica qué se
  revisó y deja la estadística en «Detalle técnico». Si no hubo datos suficientes lo dice, en vez de
  mostrar un «riesgo bajo» que nadie comprobó.
- **Cada alerta se explica y lleva a algo**: qué puede significar, qué causas normales tiene y qué
  hacer (`GUIA` en `explicacion.ts`), y debajo las operaciones concretas para empezar a revisar.
- **El color nunca va solo**: cada estado lleva también texto, icono o forma.

### Capa `src/api`

```
src/api/
├── config.ts           URL base (VITE_API_URL, por defecto /api), timeouts, nombres CSRF
├── clienteHttp.ts      instancia de axios con opciones seguras
├── ApiBase.ts          clase base: peticion({ metodo, ruta, body, headers, ... }) + get/post/put/patch/delete
├── errores.ts          ErrorApi: único tipo de error que ve la UI
├── sesion.ts           alExpirarSesion(): aviso global ante un 401
├── tipos.ts            tipos del contrato con el backend
└── servicios/          AuthApi, UsuariosApi, PerfilesApi, AnalisisApi (extienden ApiBase)
```

```ts
import { api, ErrorApi, alExpirarSesion } from './api'

alExpirarSesion(() => navegarAlLogin())

try {
  await api.auth.iniciarSesion({ usuario, contrasena })
  const analisis = await api.analisis.analizar({ transacciones })
} catch (e) {
  if (e instanceof ErrorApi) mostrar(e.message, e.validaciones)
}
```

Nuevo endpoint = nuevo método en un servicio:

```ts
export class ReportesApi extends ApiBase {
  obtener(id: number) {
    return this.get<Reporte>('/reportes/:id', { parametrosRuta: { id } })
  }
}
```

### Seguridad

- **Sesión en cookie HttpOnly**: el token nunca está al alcance de JavaScript ni en localStorage.
- **CSRF con el mecanismo nativo de axios** (`xsrfCookieName`/`xsrfHeaderName`): solo se envía a
  nuestro propio origen.
- **`allowAbsoluteUrls: false`**: ninguna ruta puede sacar la petición (ni las cookies) fuera de la API.
- **Rutas con parámetros codificados** (`encodeURIComponent`) y rechazo de segmentos `.`/`..`.
- **Errores normalizados**: la UI no recibe objetos de axios con cabeceras o configuración interna.
- **Mismo origen vía proxy** (`/api`): en desarrollo lo hace Vite; en producción, Caddy
  (ver [`Caddyfile`](Caddyfile) y [`../despliegue-fraude`](../despliegue-fraude/README.md)).

### Cadena de suministro

`axios` está fijado a una versión exacta (`1.20.0`), con procedencia firmada (SLSA) y sin las
dependencias de las versiones comprometidas en marzo de 2026 (1.14.1 / 0.30.4).
`pnpm-workspace.yaml` añade además:

| Ajuste | Efecto |
|---|---|
| `minimumReleaseAge: 1440` | no instala versiones publicadas hace menos de 24 h |
| `trustPolicy: no-downgrade` | rechaza versiones con menos evidencia de procedencia que las anteriores |
| `strictDepBuilds: true` | ninguna dependencia ejecuta scripts `postinstall` sin aprobación |

---

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is enabled on this template. See [this documentation](https://react.dev/learn/react-compiler) for more information.

Note: This will impact Vite dev & build performances.
You can also try [the experimental native React Compiler support in plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md#rust-react-compiler) by using `compiler: true` in the plugin options instead of using the Babel plugin.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
