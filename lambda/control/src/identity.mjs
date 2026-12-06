import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminGetUserCommand,
  CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';

const cognito = new CognitoIdentityProviderClient({ region: process.env.AWS_REGION });
const userPoolId = () => process.env.USER_POOL_ID;
const subOf = (attributes) => attributes?.find((attribute) => attribute.Name === 'sub')?.Value;

async function getUser(username) {
  try {
    return await cognito.send(
      new AdminGetUserCommand({ UserPoolId: userPoolId(), Username: username }),
    );
  } catch (error) {
    if (error.name === 'UserNotFoundException') return null;
    throw error;
  }
}

export const identity = {
  async exists(sub) {
    return (await getUser(sub))?.Enabled === true;
  },

  // Returns the Cognito sub and whether this call created the user. An email that
  // already exists in the pool (for example a previously failed invite) is adopted.
  async invite(email) {
    try {
      const result = await cognito.send(
        new AdminCreateUserCommand({
          UserPoolId: userPoolId(),
          Username: email,
          DesiredDeliveryMediums: ['EMAIL'],
          UserAttributes: [
            { Name: 'email', Value: email },
            { Name: 'email_verified', Value: 'true' },
          ],
        }),
      );
      return { sub: subOf(result.User.Attributes), created: true };
    } catch (error) {
      if (error.name !== 'UsernameExistsException') throw error;
      const user = await getUser(email);
      const sub = subOf(user?.UserAttributes);
      if (!sub) throw error;
      return { sub, created: false };
    }
  },

  async remove(sub) {
    try {
      await cognito.send(new AdminDeleteUserCommand({ UserPoolId: userPoolId(), Username: sub }));
    } catch (error) {
      if (error.name !== 'UserNotFoundException') throw error;
    }
  },
};
