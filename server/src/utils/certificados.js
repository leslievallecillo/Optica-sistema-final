// Algunos antivirus (Avast, por ejemplo) revisan las conexiones con su propio certificado, que está en Windows
// pero no en Node. Se añaden los del sistema; la verificación sigue activa.
import tls from "node:tls";

tls.setDefaultCACertificates?.([...tls.getCACertificates("default"), ...tls.getCACertificates("system")]);
