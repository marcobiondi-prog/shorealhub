import Link from "next/link";

/** Avviso per una funzione non inclusa nel piano, con il collegamento ai piani. */
export function PlanNotice({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`text-[0.8125rem] text-[#f2c99a] ${className}`}>
      {children}{" "}
      <Link href="/abbonamento" className="whitespace-nowrap text-accent-soft underline">
        Vedi i piani
      </Link>
    </p>
  );
}
