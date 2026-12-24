import type { NextConfig } from "next";

// Sitio 100 % estático: no necesita servidor, base de datos ni claves.
const nextConfig: NextConfig = { output: "export" };

export default nextConfig;
