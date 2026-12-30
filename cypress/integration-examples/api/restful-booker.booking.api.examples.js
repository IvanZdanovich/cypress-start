import { LONG_STAY_MIN_DAYS, PRICE, REQUIRED_FIELDS } from '../../constants/api/rb.booking.api.constraints';

const namePrefix = `RbBk_${utils.generateRandomString(6)}_`;

// Shared with partialCheckinOnly, which keeps the maximalPrice checkout.
const _maximalPriceDates = { checkin: utils.getFutureDate(10), checkout: utils.getFutureDate(12) };
const _withAllFieldsDates = { checkin: utils.getFutureDate(7), checkout: utils.getFutureDate(14) };
// Any order other than DATE_FORMAT (YYYY-MM-DD) is invalid.
const _dayFirstDateFormat = 'DD-MM-YYYY';
const _partialCheckinDate = utils.getFutureDate(8);
const _partialCheckoutDate = utils.getFutureDate(30);

// One missing-booking ID shared by every test that targets a non-existing booking.
const _nonExistingId = utils.getRandomElement([999999, 888888, 777777]);

// removeProperty clones internally and handles dotted paths such as 'bookingdates.checkin'.
const _missingRequiredFieldName = utils.getRandomElement(REQUIRED_FIELDS);

// The optional additionalneeds may be dropped by the API instead of stored empty.
const _emptyStringField = utils.getRandomElement([
  { name: 'firstname', expectedValues: [''] },
  { name: 'lastname', expectedValues: [''] },
  { name: 'additionalneeds', expectedValues: ['', undefined, null] },
]);

const validBookings = {
  withAllFields: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: true,
    bookingdates: _withAllFieldsDates,
    additionalneeds: 'Breakfast',
  },
  withoutAdditionalNeeds: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: true,
    bookingdates: { checkin: utils.getFutureDate(7), checkout: utils.getFutureDate(14) },
  },
  minimalPrice: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: PRICE.MIN,
    depositpaid: true,
    bookingdates: { checkin: utils.getFutureDate(3), checkout: utils.getFutureDate(5) },
    additionalneeds: 'None',
  },
  maximalPrice: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: PRICE.MAX,
    depositpaid: true,
    bookingdates: _maximalPriceDates,
    additionalneeds: 'VIP Suite',
  },
  sameDayCheckout: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: true,
    bookingdates: { checkin: utils.getFutureDate(5), checkout: utils.getFutureDate(5) },
    additionalneeds: 'Day use only',
  },
  longStay: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: false,
    bookingdates: {
      checkin: utils.getFutureDate(30),
      checkout: utils.getFutureDate(30 + LONG_STAY_MIN_DAYS),
    },
    additionalneeds: 'Extended stay discount',
  },
  depositNotPaid: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: false,
    bookingdates: { checkin: utils.getFutureDate(7), checkout: utils.getFutureDate(14) },
    additionalneeds: 'Payment on arrival',
  },
  // API accepts zero price as valid (promotional bookings).
  zeroPrice: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: PRICE.ZERO,
    depositpaid: true,
    bookingdates: { checkin: utils.getFutureDate(7), checkout: utils.getFutureDate(14) },
    additionalneeds: 'Promotional offer',
  },
};

const invalidBookings = {
  missingRequiredField: {
    name: _missingRequiredFieldName,
    data: utils.removeProperty(
      {
        bookingId: undefined,
        firstname: `${namePrefix}${utils.generateRandomString(4)}`,
        lastname: `${namePrefix}${utils.generateRandomString(6)}`,
        totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
        depositpaid: true,
        bookingdates: { checkin: utils.getFutureDate(7), checkout: utils.getFutureDate(14) },
        additionalneeds: null,
      },
      _missingRequiredFieldName,
    ),
  },

  priceAsString: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: 'not_a_number',
    depositpaid: true,
    bookingdates: { checkin: utils.getFutureDate(7), checkout: utils.getFutureDate(14) },
    additionalneeds: null,
  },
  depositAsString: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: 'yes',
    bookingdates: { checkin: utils.getFutureDate(7), checkout: utils.getFutureDate(14) },
    additionalneeds: null,
  },
  firstnameAsNumber: {
    bookingId: undefined,
    firstname: 12345,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: true,
    bookingdates: { checkin: utils.getFutureDate(7), checkout: utils.getFutureDate(14) },
    additionalneeds: null,
  },
  lastnameAsBoolean: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: true,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: true,
    bookingdates: { checkin: utils.getFutureDate(7), checkout: utils.getFutureDate(14) },
    additionalneeds: null,
  },
  negativePrice: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: -PRICE.MAX,
    depositpaid: true,
    bookingdates: { checkin: utils.getFutureDate(7), checkout: utils.getFutureDate(14) },
    additionalneeds: null,
  },
  invalidDateFormat: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: true,
    bookingdates: { checkin: utils.getFutureDate(7, _dayFirstDateFormat), checkout: utils.getFutureDate(14, _dayFirstDateFormat) },
    additionalneeds: null,
  },
  checkoutBeforeCheckin: {
    bookingId: undefined,
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: true,
    bookingdates: { checkin: utils.getFutureDate(14), checkout: utils.getFutureDate(7) },
    additionalneeds: null,
  },

  emptyStringField: {
    name: _emptyStringField.name,
    expectedValues: _emptyStringField.expectedValues,
    data: {
      bookingId: undefined,
      firstname: `${namePrefix}${utils.generateRandomString(4)}`,
      lastname: `${namePrefix}${utils.generateRandomString(6)}`,
      totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
      depositpaid: true,
      bookingdates: { checkin: utils.getFutureDate(7), checkout: utils.getFutureDate(14) },
      additionalneeds: null,
      [_emptyStringField.name]: '',
    },
  },
};

const invalidCredentials = {
  username: 'invalid_user',
  password: 'invalid_password',
};

const updates = {
  full: {
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    lastname: `${namePrefix}${utils.generateRandomString(6)}`,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: false,
    bookingdates: { checkin: utils.getFutureDate(20), checkout: utils.getFutureDate(25) },
    additionalneeds: 'Updated requirements',
  },
  partialMultipleFields: {
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
    totalprice: utils.getRandomNumber(PRICE.MIN, PRICE.MAX),
    depositpaid: true,
    additionalneeds: 'Multiple fields update',
  },
  // checkout kept equal to the maximalPrice booking checkout so only the checkin is updated.
  partialCheckinOnly: {
    bookingdates: { checkin: _partialCheckinDate, checkout: _maximalPriceDates.checkout },
  },
  partialCheckoutOnly: {
    bookingdates: { checkin: _partialCheckinDate, checkout: _partialCheckoutDate },
  },
  // One random field per run; the price starts above PRICE.MIN because the updated booking already has the minimal price.
  partialSingleField: utils.getRandomElement([
    { firstname: `${namePrefix}${utils.generateRandomString(4)}` },
    { lastname: `${namePrefix}${utils.generateRandomString(6)}` },
    { totalprice: utils.getRandomNumber(PRICE.MIN + 1, PRICE.MAX) },
    { additionalneeds: 'Partial update test' },
  ]),
  partialForNonExistingId: {
    firstname: `${namePrefix}${utils.generateRandomString(4)}`,
  },
};

// The API returns a booking without its ID. A partial update keeps every field it does not send, so its expected
// result is the source booking plus the sent fields.
const expectedBookings = {
  withAllFields: utils.removeProperty(validBookings.withAllFields, 'bookingId'),
  withoutAdditionalNeeds: utils.removeProperty(validBookings.withoutAdditionalNeeds, 'bookingId'),
  minimalPrice: utils.removeProperty(validBookings.minimalPrice, 'bookingId'),
  maximalPrice: utils.removeProperty(validBookings.maximalPrice, 'bookingId'),
  sameDayCheckout: utils.removeProperty(validBookings.sameDayCheckout, 'bookingId'),
  longStay: utils.removeProperty(validBookings.longStay, 'bookingId'),
  depositNotPaid: utils.removeProperty(validBookings.depositNotPaid, 'bookingId'),
  zeroPrice: utils.removeProperty(validBookings.zeroPrice, 'bookingId'),
  afterFullUpdate: updates.full,
  afterSingleFieldUpdate: { ...utils.removeProperty(validBookings.minimalPrice, 'bookingId'), ...updates.partialSingleField },
  afterCheckinUpdate: { ...utils.removeProperty(validBookings.maximalPrice, 'bookingId'), ...updates.partialCheckinOnly },
  afterCheckoutUpdate: { ...utils.removeProperty(validBookings.maximalPrice, 'bookingId'), ...updates.partialCheckoutOnly },
  afterMultipleFieldsUpdate: { ...utils.removeProperty(validBookings.longStay, 'bookingId'), ...updates.partialMultipleFields },
};

const filters = {
  byDateRange: _withAllFieldsDates,
  nonExisting: {
    firstname: `${namePrefix}${utils.generateRandomString(15)}`,
    lastname: `${namePrefix}${utils.generateRandomString(15)}`,
  },
};

const invalidIds = {
  nonExistingId: _nonExistingId,
  stringId: 'not_a_number',
  negativeId: -1,
  zeroId: 0,
  specialId: 'abc@123',
};

const auth = { token: undefined };

const invalidToken = 'invalid_token';

const noFail = { failOnStatusCode: false };

// Adds the runtime token as a getter on the request, keeping the request's own getters intact.
const authorized = (request) => Object.defineProperty(request, 'token', { get: () => auth.token, enumerable: true });

export const booking__examples = {
  namePrefix,
  auth,
  validBookings,
  invalidBookings,
  invalidCredentials,
  invalidToken,
  updates,
  expectedBookings,
  filters,
  invalidIds,

  authRequests: {
    invalidCredentials: { body: invalidCredentials, restOptions: noFail },
  },

  createRequests: {
    withAllFields: { body: validBookings.withAllFields },
    withoutAdditionalNeeds: { body: validBookings.withoutAdditionalNeeds },
    minimalPrice: { body: validBookings.minimalPrice },
    maximalPrice: { body: validBookings.maximalPrice },
    sameDayCheckout: { body: validBookings.sameDayCheckout },
    longStay: { body: validBookings.longStay },
    depositNotPaid: { body: validBookings.depositNotPaid },
    zeroPrice: { body: validBookings.zeroPrice },
    missingRequiredField: { body: invalidBookings.missingRequiredField.data, restOptions: noFail },
    priceAsString: { body: invalidBookings.priceAsString, restOptions: noFail },
    depositAsString: { body: invalidBookings.depositAsString, restOptions: noFail },
    firstnameAsNumber: { body: invalidBookings.firstnameAsNumber, restOptions: noFail },
    lastnameAsBoolean: { body: invalidBookings.lastnameAsBoolean, restOptions: noFail },
    negativePrice: { body: invalidBookings.negativePrice },
    invalidDateFormat: { body: invalidBookings.invalidDateFormat, restOptions: noFail },
    checkoutBeforeCheckin: { body: invalidBookings.checkoutBeforeCheckin },
    emptyStringField: { body: invalidBookings.emptyStringField.data, restOptions: noFail },
  },

  listRequests: {
    all: {},
    byFirstname: { qs: { firstname: validBookings.withAllFields.firstname } },
    byLastname: { qs: { lastname: validBookings.withAllFields.lastname } },
    byFullName: { qs: { firstname: validBookings.withAllFields.firstname, lastname: validBookings.withAllFields.lastname } },
    byDateRange: { qs: filters.byDateRange },
    byNonExistingName: { qs: filters.nonExisting },
  },

  retrieveRequests: {
    withAllFields: {
      get bookingId() {
        return validBookings.withAllFields.bookingId;
      },
    },
    deletedBooking: {
      get bookingId() {
        return validBookings.withAllFields.bookingId;
      },
      restOptions: noFail,
    },
    nonExistingId: { bookingId: invalidIds.nonExistingId, restOptions: noFail },
    stringId: { bookingId: invalidIds.stringId, restOptions: noFail },
    negativeId: { bookingId: invalidIds.negativeId, restOptions: noFail },
    zeroId: { bookingId: invalidIds.zeroId, restOptions: noFail },
    // Half above an ID this run created, so the booking that a truncated ID returns is known.
    floatId: {
      get bookingId() {
        return validBookings.withAllFields.bookingId + 0.5;
      },
      restOptions: noFail,
    },
    specialId: { bookingId: invalidIds.specialId, restOptions: noFail },
  },

  updateRequests: {
    full: authorized({
      get bookingId() {
        return validBookings.withAllFields.bookingId;
      },
      body: updates.full,
    }),
    withInvalidToken: {
      token: invalidToken,
      get bookingId() {
        return validBookings.withoutAdditionalNeeds.bookingId;
      },
      body: updates.full,
      restOptions: noFail,
    },
    nonExistingId: authorized({
      bookingId: invalidIds.nonExistingId,
      body: updates.full,
      restOptions: noFail,
    }),
  },

  partialUpdateRequests: {
    singleField: authorized({
      get bookingId() {
        return validBookings.minimalPrice.bookingId;
      },
      body: updates.partialSingleField,
    }),
    checkinOnly: authorized({
      get bookingId() {
        return validBookings.maximalPrice.bookingId;
      },
      body: updates.partialCheckinOnly,
    }),
    checkoutOnly: authorized({
      get bookingId() {
        return validBookings.maximalPrice.bookingId;
      },
      body: updates.partialCheckoutOnly,
    }),
    multipleFields: authorized({
      get bookingId() {
        return validBookings.longStay.bookingId;
      },
      body: updates.partialMultipleFields,
    }),
    withInvalidToken: {
      token: invalidToken,
      get bookingId() {
        return validBookings.depositNotPaid.bookingId;
      },
      body: updates.partialMultipleFields,
      restOptions: noFail,
    },
    nonExistingId: authorized({
      bookingId: invalidIds.nonExistingId,
      body: updates.partialForNonExistingId,
      restOptions: noFail,
    }),
  },

  deleteRequests: {
    withAllFields: authorized({
      get bookingId() {
        return validBookings.withAllFields.bookingId;
      },
    }),
    withInvalidToken: {
      token: invalidToken,
      get bookingId() {
        return validBookings.sameDayCheckout.bookingId;
      },
      restOptions: noFail,
    },
    nonExistingId: authorized({
      bookingId: invalidIds.nonExistingId,
      restOptions: noFail,
    }),
  },
};
