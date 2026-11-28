import { Link } from 'react-router';
import { Card, EmptyState, buttonClasses } from '../components/ui';

export function NotFoundPage() {
  return (
    <Card>
      <EmptyState
        title="Page not found"
        description="The page you are looking for doesn't exist or has been moved."
        action={<Link to="/" className={buttonClasses('secondary')}>Go to dashboard</Link>}
      />
    </Card>
  );
}
