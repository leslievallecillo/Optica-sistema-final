import { Router } from "express";
import { requireAuth, exigirCabeceraAjax } from "../../middleware/auth.js";
import { clientes } from "./clientes.js";
import { expedientes } from "./expedientes.js";
import { inventario } from "./inventario.js";
import { compras } from "./compras.js";
import { ventas } from "./ventas.js";
import { entregas } from "./entregas.js";
import { citas } from "./citas.js";
import { config } from "./config.js";
import { reportes } from "./reportes.js";
import { contabilidad } from "./contabilidad.js";
import { sistema } from "./sistema.js";

// Todo lo administrativo exige sesión y la cabecera anti-CSRF; cada módulo valida además el rol.
export const admin = Router();
admin.use(requireAuth, exigirCabeceraAjax);
admin.use("/clientes", clientes);
admin.use("/expedientes", expedientes);
admin.use("/inventario", inventario);
admin.use("/compras", compras);
admin.use("/ventas", ventas);
admin.use("/entregas", entregas);
admin.use("/citas", citas);
admin.use("/config", config);
admin.use("/reportes", reportes);
admin.use("/contabilidad", contabilidad);
admin.use("/", sistema);
