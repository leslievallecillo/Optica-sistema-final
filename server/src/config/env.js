const required = (name, fallback) => {
  const value = process.env[name] ?? fallback;
  if (value === undefined) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
};

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 4000),
  clientOrigin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173",
  databaseUrl: required("DATABASE_URL", "postgresql://optica:optica2020@localhost:5433/optica2020"),
  databaseSsl: process.env.DATABASE_SSL === "true",
  googleClientId: (process.env.GOOGLE_CLIENT_ID ?? "").trim(),
};
env.isProd = env.nodeEnv === "production";
