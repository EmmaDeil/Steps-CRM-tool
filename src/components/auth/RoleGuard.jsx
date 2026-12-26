import PropTypes from 'prop-types';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import { resolveOrgRole } from '../modules/tasks/utils/taskHelpers';

export default function RoleGuard({ allowedOrgRoles = [], children, fallback = null }) {
  const { user } = useAuth();
  const orgRole = resolveOrgRole(user);

  if (allowedOrgRoles.length > 0 && !allowedOrgRoles.includes(orgRole)) {
    if (fallback) return fallback;
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto mb-2" />
        <h3 className="text-base font-semibold text-amber-900">Restricted Section</h3>
        <p className="text-sm text-amber-700 mt-1">
          You need {allowedOrgRoles.join(' or ')} permissions to access this area.
        </p>
      </div>
    );
  }

  return children;
}

RoleGuard.propTypes = {
  allowedOrgRoles: PropTypes.arrayOf(PropTypes.string),
  children: PropTypes.node.isRequired,
  fallback: PropTypes.node,
};
