import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "react-router";
import { Seo } from "@/lib/seo";
import { NexoraLogo } from "@/components/NexoraBrand";

export default function NotFound() {
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background p-4 text-foreground">
      <Seo title="Página não encontrada" canonicalPath="/404" noindex />
      <Card className="w-full max-w-sm border-border bg-card text-center text-card-foreground shadow-[0_24px_64px_rgba(0,0,0,0.18)]">
        <CardHeader className="items-center gap-3">
          <Link to="/" className="mx-auto" aria-label="Nexora — página inicial">
            <NexoraLogo className="h-7 w-[120px]" decorative />
          </Link>
          <CardTitle className="text-4xl font-bold">404</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground">
            Esta página não existe ou foi movida.
          </p>
          <Button
            asChild
            className="min-h-11 w-full bg-[#5865F2] hover:bg-[#4752C4]"
          >
            <Link to="/">Voltar ao Nexora</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
