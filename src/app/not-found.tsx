import Link from "next/link";

export default function NotFound() {
  return (
    <section className="wrap sec text-center">
      <p className="cm m-0">// 404 · not here</p>
      <h1 className="h2 mt-5">
        No page answers <em>this address.</em>
      </h1>
      <Link href="/pools" className="btn mt-8">
        Decode the newest swap instead
      </Link>
    </section>
  );
}
