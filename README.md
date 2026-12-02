# ContentFlow — Explotación de Datos NoSQL (BDY0101 Forma A)

Pipeline de extracción, limpieza, transformación y visualización analítica para el caso **ContentFlow** sobre **MongoDB Atlas**, **Apache NiFi** y **MongoDB Atlas Charts**.

## Arquitectura del flujo

Archivos JSON (Anexo) -> MongoDB Atlas (contentflow) -> Apache NiFi (reacciones_limpias) -> actualizar.js -> MongoDB Atlas (contentflow_analitica) -> Atlas Charts

## Estructura de la carpeta

- `README.md`: documentación y pasos de ejecución.
- `docker-compose.yml`: definición de entorno contenedorizado con `mongo:8.0`.
- `actualizar.js`: script de `mongosh` para construir y actualizar las colecciones analíticas sin duplicar datos.
- `nifi/`: definición del flujo de Apache NiFi exportada en JSON (`GetMongo` -> `QueryRecord` -> `PutMongoRecord`).
- `evidencias/`: capturas del proceso, transformaciones, KPIs y dashboard.

## Pasos de ejecución

### 1. Carga inicial de datos en `contentflow`
Con los archivos JSON del anexo descomprimidos en la carpeta de datos, ejecuta la carga hacia tu clúster de MongoDB Atlas (`Cluster0`) usando tu host y usuario sin guardar credenciales en archivos:

```bash
docker run --rm -it -v "${PWD}/datos/datos:/datos" mongo:8.0 \
  mongosh "mongodb+srv://<TU-HOST-ATLAS>/" --username <usuario> --file /datos/cargar.js
```

En Windows (PowerShell):

```powershell
docker run --rm -it -v "${PWD}/datos/datos:/datos" mongo:8.0 `
  mongosh "mongodb+srv://<TU-HOST-ATLAS>/" --username <usuario> --file /datos/cargar.js
```

Esto crea la base `contentflow` con las colecciones iniciales (`usuarios`, `publicaciones`, `reacciones`, `comentarios` y `campanas`).

### 2. Limpieza de reacciones duplicadas en Apache NiFi
1. Revisa o importa el flujo JSON ubicado en `nifi/`.
2. Configura `GetMongo` leyendo `contentflow.reacciones` (`Results Per FlowFile: 5000`).
3. En `QueryRecord`, ejecuta la consulta para eliminar duplicados:

```sql
SELECT DISTINCT usuario_id, publicacion_id, tipo_reaccion, fecha
```

4. Configura `PutMongoRecord` para escribir las reacciones únicas en `contentflow.reacciones_limpias`.

### 3. Generación y actualización de `contentflow_analitica`
Conéctate a tu clúster con `mongosh` (usando `<TU-HOST-ATLAS>` y `<usuario>`) y ejecuta `actualizar.js`:

```bash
mongosh "mongodb+srv://<TU-HOST-ATLAS>/" --username <usuario> --file actualizar.js
```

El script lee las colecciones de `contentflow` y reemplaza sin duplicar datos estas tres colecciones en `contentflow_analitica`:
- `interacciones_publicacion`
- `actividad_usuario`
- `cumplimiento_campanas`

### 4. Visualización en Atlas Charts
1. Abre el tablero **ContentFlow - Panel de interacción** conectado únicamente a las colecciones de `contentflow_analitica`.
2. Verifica los KPIs **K1–K4** (con su meta indicada en el título) y las visualizaciones **V1–V5**.
3. Mantén activo el filtro de dashboard por `categoria` y revisa la actualización automática.

## Seguridad y buenas prácticas
Este repositorio no contiene contraseñas ni cadenas de conexión con credenciales reales; los valores de conexión se ingresan al momento de ejecutar los comandos.