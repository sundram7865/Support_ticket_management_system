import bcrypt from 'bcryptjs';
import { User, type UserDocument } from '../models/user.model.js';
import { AppError } from '../utils/AppError.js';
import { signAccessToken } from '../utils/jwt.js';
import type { LoginInput, RegisterInput } from '../validators/auth.validators.js';

// Compared against when the email is unknown so both failure paths take the same time
// (prevents discovering registered emails through response timing).
const DUMMY_HASH = bcrypt.hashSync('timing-attack-mitigation', 10);

function issueSession(user: UserDocument) {
  const token = signAccessToken({ sub: user.id as string, role: user.role });
  return { user, token };
}

export async function registerUser(input: RegisterInput) {
  if (await User.exists({ email: input.email })) {
    throw AppError.conflict('An account with this email already exists', 'EMAIL_TAKEN');
  }
  // Role is never taken from the request: public registration always creates a regular user.
  const user = await User.create({ ...input, role: 'user' });
  return issueSession(user);
}

export async function loginUser(input: LoginInput) {
  const user = await User.findOne({ email: input.email }).select('+password');
  const passwordMatches = await bcrypt.compare(input.password, user?.password ?? DUMMY_HASH);

  if (!user || !passwordMatches) {
    throw AppError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }
  return issueSession(user);
}

export async function getProfile(userId: string): Promise<UserDocument> {
  const user = await User.findById(userId);
  if (!user) throw AppError.notFound('User not found', 'USER_NOT_FOUND');
  return user;
}
