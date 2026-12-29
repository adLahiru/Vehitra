import "@fontsource-variable/manrope";
import "./style.css";
import { title } from "../lib/model";
export const metadata = {
	title,
	description: "Vehicle documents, servicing and reminders",
	manifest: "/manifest.webmanifest",
	icons: { apple: "/apple.png", icon: "/192.png" },
};
export const viewport = { themeColor: "#087865", viewportFit: "cover" };
export default function Layout({ children }: { children: React.ReactNode }) {
	return (
		<html lang="en">
			<body>{children}</body>
		</html>
	);
}
