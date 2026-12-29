import { title } from "../lib/model";
import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
	return {
		name: title,
		short_name: title,
		id: "/",
		scope: "/",
		start_url: "/",
		display: "standalone",
		background_color: "#f6faf8",
		theme_color: "#087865",
		icons: [192, 512, 512].map((n, i) => ({
			src: "/" + n + ".png",
			sizes: n + "x" + n,
			type: "image/png",
			purpose: i === 2 ? "maskable" : "any",
		})),
	};
}
