import { Link, useLocation } from "react-router-dom";

export default function PageNotFound() {
    const location = useLocation();
    return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-background">
            <div className="max-w-md text-center space-y-5">
                <p className="text-7xl font-light text-muted-foreground/40">404</p>
                <h1 className="font-heading text-2xl">Page Not Found</h1>
                <p className="text-muted-foreground">The page “{location.pathname}” does not exist.</p>
                <Link to="/" className="inline-flex px-4 py-2 rounded-lg border border-border hover:bg-muted">Go home</Link>
            </div>
        </div>
    );
}
